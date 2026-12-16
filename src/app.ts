import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import apiRoutes from "./routes/index.js";
import { notFoundHandler } from "./middlewares/not-found.js";
import { globalErrorHandler } from "./middlewares/global-error.js";

const app = express();

app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "Welcome to PixelMart API",
  });
});

app.use("/api", apiRoutes);

// Handle unknown routes
app.use(notFoundHandler);

// Handle application errors
app.use(globalErrorHandler);

export default app;
