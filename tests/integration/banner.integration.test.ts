import request from "supertest";
import crypto from "crypto";
import app from "../../src/app";
import pool from "../../src/db/index";
import { redisClient } from "../../src/config/redis";
import { TokenService } from "../../src/utils/token";
import { USER_ROLES } from "../../src/enums";
import { emailWorker } from "../../src/shared/email/email.worker";
import { emailQueue } from "../../src/shared/email/email.queue";
import { transporter } from "../../src/shared/email/mailer";
import { bullConnection } from "../../src/shared/queue/bullmq-connection";

// 1x1 PNG — multer + sharp imageOptimize needs a real image buffer
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

const tokenService = new TokenService();

function adminAuth() {
  const accessToken = tokenService.generateAccessToken({
    user_id: 1,
    role: USER_ROLES.SUPER_ADMIN,
  });
  const csrfToken = crypto.randomBytes(32).toString("hex");

  return {
    Authorization: `Bearer ${accessToken}`,
    Cookie: `csrfToken=${csrfToken}`,
    "X-CSRF-Token": csrfToken,
  };
}

beforeAll(async () => {
  // Table should already exist via migrate:test; ensure schema is present
  await pool.query(`
    CREATE TABLE IF NOT EXISTS banners (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      banner_image TEXT NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deleted')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
});

beforeEach(async () => {
  await pool.query("TRUNCATE TABLE banners RESTART IDENTITY CASCADE");
  await redisClient.del("banners");
});

afterAll(async () => {
  await emailWorker.close();
  await emailQueue.close();
  await bullConnection.quit();
  await redisClient.quit();
  await pool.end();
  transporter.close();
});

describe("POST /api/v1/banner", () => {
  it("should create a banner and persist it to the database", async () => {
    const res = await request(app)
      .post("/api/v1/banner")
      .set(adminAuth())
      .field("title", "Summer Sale")
      .attach("banner_image", PNG_1X1, {
        filename: "banner.png",
        contentType: "image/png",
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toBe("Summer Sale");
    expect(res.body.data.banner_image).toBeTruthy();

    const { rows } = await pool.query(
      "SELECT * FROM banners WHERE title = $1",
      ["Summer Sale"]
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].banner_image).toBeTruthy();
  });

  it("should return 400 when title is missing", async () => {
    const res = await request(app)
      .post("/api/v1/banner")
      .set(adminAuth())
      .attach("banner_image", PNG_1X1, {
        filename: "banner.png",
        contentType: "image/png",
      });

    expect(res.statusCode).toBe(400);

    const { rows } = await pool.query("SELECT * FROM banners");
    expect(rows).toHaveLength(0);
  });

  it("should return 401 when not authenticated", async () => {
    const res = await request(app)
      .post("/api/v1/banner")
      .field("title", "No Auth Banner")
      .attach("banner_image", PNG_1X1, {
        filename: "banner.png",
        contentType: "image/png",
      });

    expect(res.statusCode).toBe(401);
  });
});

describe("GET /api/v1/banner/public-banner", () => {
  it("should return banners from the database", async () => {
    await pool.query(
      `INSERT INTO banners (title, banner_image, status) VALUES
       ('Active Banner', '/banners/a.png', 'active'),
       ('Deleted Banner', '/banners/b.png', 'deleted')`
    );

    const res = await request(app).get("/api/v1/banner/public-banner");

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0]).toMatchObject({
      title: "Active Banner",
      banner_image: "/banners/a.png",
    });
  });
});
