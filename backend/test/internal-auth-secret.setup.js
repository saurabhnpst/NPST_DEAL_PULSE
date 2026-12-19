// Tests only: services refuse to start without INTERNAL_AUTH_SECRET, and service clients sign their calls with it.
process.env.INTERNAL_AUTH_SECRET = process.env.INTERNAL_AUTH_SECRET || 'test-only-internal-auth-secret-not-for-real-use';
