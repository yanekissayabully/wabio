-- Условия автоматизаций по событиям: документ подписан, оплата получена.
ALTER TYPE "AutomationTriggerType" ADD VALUE 'DOCUMENT_SIGNED';
ALTER TYPE "AutomationTriggerType" ADD VALUE 'PAYMENT_RECEIVED';
