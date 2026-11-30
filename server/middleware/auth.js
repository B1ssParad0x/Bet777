/**
 * Bet777 — Auth middleware
 * Protects game and wallet routes; attaches current user to req.
 */

// TODO: verify session/token, reject unauthenticated requests
module.exports = function authMiddleware(req, res, next) {
  next();
};
