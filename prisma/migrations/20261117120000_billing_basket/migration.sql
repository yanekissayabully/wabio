-- Корзина вместо тарифов: режим биллинга компании, срок пробного периода и оплаты, число оплаченных мест и подключённые опции.
-- Все существующие компании остаются в режиме LEGACY (без лимитов и блокировок).
CREATE TYPE "BillingMode" AS ENUM ('LEGACY', 'BASKET');

ALTER TABLE "Company"
  ADD COLUMN "billingMode" "BillingMode" NOT NULL DEFAULT 'LEGACY',
  ADD COLUMN "trialEndsAt" TIMESTAMP(3),
  ADD COLUMN "paidUntil" TIMESTAMP(3),
  ADD COLUMN "paidSeats" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "addons" TEXT[] DEFAULT ARRAY[]::TEXT[];
