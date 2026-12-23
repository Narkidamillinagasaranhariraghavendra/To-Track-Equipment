const jwt = require("jsonwebtoken");

const JWT_ISSUER = "equipment-tracker";
const JWT_AUDIENCE = "equipment-tracker";

function getCookie(cookieHeader, cookieName) {
  if (typeof cookieHeader !== "string") return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator >= 0 && part.slice(0, separator).trim() === cookieName) {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}

function getToken(request, cookieName) {
  const authorization = request.headers.authorization;
  if (typeof authorization === "string") {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    return match ? match[1] : null;
  }
  return getCookie(request.headers.cookie, cookieName);
}

function verifyToken(token, jwtSecret) {
  try {
    const payload = jwt.verify(token, jwtSecret, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE
    });
    return typeof payload === "object" && typeof payload.username === "string" ? payload : null;
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return null;
    throw error;
  }
}

function createAuthMiddleware({ jwtSecret, cookieName }) {
  function authenticate(request) {
    const token = getToken(request, cookieName);
    return token ? verifyToken(token, jwtSecret) : null;
  }

  function requireAuth(req, res, next) {
    const identity = authenticate(req);
    if (!identity) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    req.auth = identity;
    next();
  }

  function optionalAuth(req, res, next) {
    req.auth = authenticate(req);
    next();
  }

  function requireSocketAuth(socket, next) {
    const authToken = socket.handshake.auth && socket.handshake.auth.token;
    const identity = authToken
      ? verifyToken(authToken, jwtSecret)
      : authenticate({ headers: socket.handshake.headers });
    if (!identity) {
      next(new Error("Authentication required"));
      return;
    }
    socket.data.username = identity.username;
    next();
  }

  return { requireAuth, optionalAuth, requireSocketAuth };
}

module.exports = { createAuthMiddleware };
