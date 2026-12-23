const test = require("node:test");
const assert = require("node:assert/strict");
const { io: connectSocket } = require("socket.io-client");
const { createApplication } = require("../server");

function createMemoryModels() {
  const users = new Map();
  const equipment = new Map();
  let nextId = 1;

  const userModel = {
    async findCredentialsByUsername(username) {
      return users.get(username) || null;
    },
    async create(userData) {
      if (users.has(userData.username)) return null;
      users.set(userData.username, userData);
      return { username: userData.username };
    }
  };

  const equipmentModel = {
    async findAll() {
      return Array.from(equipment.values());
    },
    async create(item) {
      const timestamp = new Date().toISOString();
      const record = {
        id: nextId.toString(16).padStart(24, "0"),
        ...item,
        created_at: timestamp,
        updated_at: timestamp
      };
      nextId += 1;
      equipment.set(record.id, record);
      return record;
    },
    async update(id, item) {
      const existing = equipment.get(id);
      if (!existing) return null;
      const updated = { ...existing, ...item, updated_at: new Date().toISOString() };
      equipment.set(id, updated);
      return updated;
    },
    async delete(id) {
      return equipment.delete(id);
    }
  };

  return { userModel, equipmentModel };
}

test("authenticated equipment CRUD broadcasts live changes", async (t) => {
  const { userModel, equipmentModel } = createMemoryModels();
  const { server, io, db } = await createApplication({
    jwtSecret: "test-jwt-secret",
    userModel,
    equipmentModel
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await new Promise((resolve) => io.close(resolve));
    if (db) await db.close();
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const homepage = await fetch(baseUrl);
  assert.equal(homepage.status, 200);
  assert.match(await homepage.text(), /Equipment Tracker/);

  const unauthorized = await fetch(`${baseUrl}/api/equipment`);
  assert.equal(unauthorized.status, 401);

  const unauthenticated = await fetch(`${baseUrl}/api/auth/me`);
  assert.deepEqual(await unauthenticated.json(), { authenticated: false, username: null });

  const malformed = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{"
  });
  assert.equal(malformed.status, 400);

  const invalidRegistration = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "bad name", password: "short" })
  });
  assert.equal(invalidRegistration.status, 400);

  const registration = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "test-operator", password: "test-password" })
  });
  assert.equal(registration.status, 201);
  assert.deepEqual(await registration.json(), { username: "test-operator" });

  const duplicateRegistration = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "TEST-OPERATOR", password: "test-password" })
  });
  assert.equal(duplicateRegistration.status, 409);

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "test-operator", password: "test-password" })
  });
  assert.equal(login.status, 200);
  const setCookie = login.headers.get("set-cookie");
  assert.match(setCookie, /^equipment\.token=/);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.doesNotMatch(setCookie, /equipment\.sid/);
  const cookie = setCookie.split(";")[0];
  const token = cookie.slice(cookie.indexOf("=") + 1);
  const authenticated = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
  assert.deepEqual(await authenticated.json(), { authenticated: true, username: "test-operator" });

  const invalidToken = await fetch(`${baseUrl}/api/equipment`, {
    headers: { Cookie: `equipment.token=${token}invalid` }
  });
  assert.equal(invalidToken.status, 401);

  const bearerListing = await fetch(`${baseUrl}/api/equipment`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(bearerListing.status, 200);

  const socket = connectSocket(baseUrl, {
    extraHeaders: { Cookie: cookie },
    transports: ["websocket"]
  });
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  t.after(() => socket.close());

  const invalid = await fetch(`${baseUrl}/api/equipment`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ name: "ROV", type: "Vehicle", status: "Lost" })
  });
  assert.equal(invalid.status, 400);

  const createdEvent = new Promise((resolve) => socket.once("equipment:changed", resolve));
  const createdResponse = await fetch(`${baseUrl}/api/equipment`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ name: "BlueROV2", type: "ROV", status: "Available" })
  });
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  assert.deepEqual(await createdEvent, { action: "created", item: created });

  const listing = await fetch(`${baseUrl}/api/equipment`, { headers: { Cookie: cookie } });
  assert.equal((await listing.json()).length, 1);

  const updatedEvent = new Promise((resolve) => socket.once("equipment:changed", resolve));
  const updatedResponse = await fetch(`${baseUrl}/api/equipment/${created.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ name: "BlueROV2 Heavy", type: "ROV", status: "In Use" })
  });
  assert.equal(updatedResponse.status, 200);
  const updated = await updatedResponse.json();
  assert.equal(updated.status, "In Use");
  assert.deepEqual(await updatedEvent, { action: "updated", item: updated });

  const deletedEvent = new Promise((resolve) => socket.once("equipment:changed", resolve));
  const deletedResponse = await fetch(`${baseUrl}/api/equipment/${created.id}`, {
    method: "DELETE",
    headers: { Cookie: cookie }
  });
  assert.equal(deletedResponse.status, 204);
  assert.deepEqual(await deletedEvent, { action: "deleted", id: created.id });

  const logout = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: { Cookie: cookie }
  });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get("set-cookie"), /Expires=Thu, 01 Jan 1970/i);
});
