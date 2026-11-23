-- Свой ключ OpenAI компании (хранится зашифрованным) и последние 4 символа для показа в настройках.
ALTER TABLE "AiSettings" ADD COLUMN "apiKey" TEXT, ADD COLUMN "apiKeyLast4" TEXT;
