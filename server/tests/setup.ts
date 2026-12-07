// Runs before each test file's imports: env must be set before src/config/env.ts is evaluated.
process.env.MONGODB_URI ??= "mongodb://placeholder/unused"; // tests connect to mongodb-memory-server directly
process.env.JWT_ACCESS_SECRET = "test-access-secret-0123456789abcdefghijklmnop";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-0123456789abcdefghijklmno";
process.env.AUTH_RATE_LIMIT_MAX = "1000";
process.env.SWIPE_RATE_LIMIT_MAX = "1000";
process.env.LOG_LEVEL = "silent";
