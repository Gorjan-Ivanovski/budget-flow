import { Router } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import budgetsRouter from "./budgets";
import transactionsRouter from "./transactions";
import reportsRouter from "./reports";
import onboardingRouter from "./onboarding";
import seedRouter from "./seed";
import inboxRouter from "./inbox";
import basiqRouter from "./basiq";

const router = Router();

router.use("/", healthRouter);
router.use("/auth", authRouter);
router.use("/budgets", budgetsRouter);
router.use("/transactions", transactionsRouter);
router.use("/reports", reportsRouter);
router.use("/onboarding", onboardingRouter);
router.use("/seed", seedRouter);
router.use("/inbox", inboxRouter);
router.use("/basiq", basiqRouter);

export default router;
