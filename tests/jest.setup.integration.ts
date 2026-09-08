// NEW: eta test file gulo run howar AGE load hoy (setupFiles e reference
// kora hoyeche). Env variable set kora hocche `.env.test` theke, jate
// app.ts import howar somoy shothik (test) DB/Redis host/port pay.
import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../.env.test") });
