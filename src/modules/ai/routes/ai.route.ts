import { Router } from "express";
import { recommendProductsController } from "../controllers/ai.controller.js";

const router = Router();

router.post("/recommendations", recommendProductsController);

export default router;
