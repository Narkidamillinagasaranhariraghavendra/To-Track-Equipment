const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,32}$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

const TOKEN_TTL_SECONDS = 8 * 60 * 60;

function createAuthController({ userModel, jwtSecret, cookieName, cookieSecure }) {
  function verifyPassword(candidate, user) {
    if (!user) return false;
    const passwordSalt = Buffer.from(user.password_salt, "hex");
    const passwordHash = Buffer.from(user.password_hash, "hex");
    const candidateHash = crypto.scryptSync(candidate, passwordSalt, 64);
    return crypto.timingSafeEqual(passwordHash, candidateHash);
  }

  return {
    me(req, res) {
      res.json({
        authenticated: Boolean(req.auth),
        username: req.auth ? req.auth.username : null
      });
    },

    async register(req, res) {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
      const password = typeof body.password === "string" ? body.password : "";
      if (!USERNAME_PATTERN.test(username)) {
        res.status(400).json({ error: "Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens." });
        return;
      }
      if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
        res.status(400).json({ error: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.` });
        return;
      }
      const passwordSalt = crypto.randomBytes(16);
      const passwordHash = crypto.scryptSync(password, passwordSalt, 64);
      const user = await userModel.create({
        username,
        password_salt: passwordSalt.toString("hex"),
        password_hash: passwordHash.toString("hex")
      });
      if (!user) {
        res.status(409).json({ error: "That username is already registered." });
        return;
      }
      res.status(201).json({ username: user.username });
    },

    async login(req, res) {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const providedUsername = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
      const providedPassword = typeof body.password === "string" ? body.password : "";
      const user = await userModel.findCredentialsByUsername(providedUsername);
      if (!verifyPassword(providedPassword, user)) {
        res.status(401).json({ error: "Incorrect username or password." });
        return;
      }
      const token = jwt.sign(
        { username: user.username },
        jwtSecret,
        {
          algorithm: "HS256",
          expiresIn: TOKEN_TTL_SECONDS,
          issuer: "equipment-tracker",
          audience: "equipment-tracker"
        }
      );
      res.cookie(cookieName, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: cookieSecure,
        maxAge: TOKEN_TTL_SECONDS * 1000,
        path: "/"
      });
      res.json({ authenticated: true, username: user.username });
    },

    logout(req, res) {
      res.clearCookie(cookieName, {
        httpOnly: true,
        sameSite: "lax",
        secure: cookieSecure,
        path: "/"
      });
      res.status(204).end();
    }
  };
}

module.exports = { createAuthController };
