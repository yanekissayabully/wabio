-- Индексы для точечного живого обновления инбокса (/api/notifications/poll: какие чаты изменились с прошлого опроса)
-- CreateIndex
CREATE INDEX "Contact_companyId_lastMessageAt_idx" ON "Contact"("companyId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "Deal_companyId_updatedAt_idx" ON "Deal"("companyId", "updatedAt");
