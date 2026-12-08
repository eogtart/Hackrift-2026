// Runs before each test file's imports: env must be set before src/config/env.ts is evaluated.
process.env.MONGODB_URI ??= "mongodb://placeholder/unused"; // tests connect to mongodb-memory-server directly
process.env.JWT_ACCESS_SECRET = "test-access-secret-0123456789abcdefghijklmnop";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-0123456789abcdefghijklmno";
// AUTH_RATE_LIMIT_MAX intentionally unset: NODE_ENV=test defaults to 1000, so tests never trip it.
delete process.env.AUTH_RATE_LIMIT_MAX;
process.env.SWIPE_RATE_LIMIT_MAX = "1000";
process.env.LOG_LEVEL = "silent";
process.env.GEMINI_API_KEY = "test-gemini-key-SECRET-0123"; // a fake key: the SDK is always mocked in tests
process.env.UNLIMITED_SWIPES = "false"; // a local .env with the dev flag on must not change test behaviour
