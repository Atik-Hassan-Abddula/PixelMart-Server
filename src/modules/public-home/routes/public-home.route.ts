import { Router } from "express";
import { listFeaturedCreatorsController, listHomepageReviewsController, listPublicCategoriesController } from "../controllers/public-home.controller.js";

const router = Router();

router.get("/categories", listPublicCategoriesController);
router.get("/creators", listFeaturedCreatorsController);
router.get("/reviews", listHomepageReviewsController);

export default router;
