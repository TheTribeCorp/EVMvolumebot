import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import botRouter from "./bot.js";
import tokensRouter from "./tokens.js";
import walletsRouter from "./wallets.js";
import transactionsRouter from "./transactions.js";
import statsRouter from "./stats.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(botRouter);
router.use(tokensRouter);
router.use(walletsRouter);
router.use(transactionsRouter);
router.use(statsRouter);

export default router;
