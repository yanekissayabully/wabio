# Бэкапы боевой базы Wabio и восстановление

## Что работает

- Workflow [.github/workflows/db-backup.yml](.github/workflows/db-backup.yml) каждые 6 часов снимает полную копию боевой базы (ветка `main` Neon).
- Копия сжимается и шифруется ключом `age`, затем уходит в бакет Cloudflare R2, папка `backups/`.
- Хранятся копии за последние 14 дней, более старые удаляются автоматически.
- Запустить вручную: GitHub → Actions → DB backup → Run workflow.

Это дополнение к истории Neon (6 часов), а не замена.

## Секреты в GitHub (Settings → Secrets and variables → Actions)

| Имя | Что положить |
|---|---|
| `BACKUP_DATABASE_URL` | **прямая** (не pooled) строка подключения к ветке `main` Neon. Берётся в консоли Neon, проект `sparkling-salad-25231690`, ветка main, Connect, Pooled выключен |
| `BACKUP_AGE_RECIPIENT` | публичный ключ `age1...` (см. ниже) |
| `R2_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` из Cloudflare R2 |
| `R2_BUCKET` | имя бакета, например `wabio-backups` |
| `R2_ACCESS_KEY_ID` | ключ API R2 с правом записи в этот бакет |
| `R2_SECRET_ACCESS_KEY` | секрет того же ключа |

## Ключ шифрования (главное)

Без приватного ключа копии не расшифровать. Потеряешь его — потеряешь все бэкапы.

1. Создать ключ на своём компьютере: `age-keygen -o wabio-backup-key.txt`
2. В файле будет публичный ключ (`# public key: age1...`) и приватный (`AGE-SECRET-KEY-...`).
3. Публичный ключ положить в секрет `BACKUP_AGE_RECIPIENT`.
4. Приватный ключ **не** класть в GitHub и не в репозиторий. Хранить в менеджере паролей и на втором носителе.

## Восстановление

1. Скачать нужный файл `wabio-YYYYMMDDTHHMMSSZ.sql.gz.age` из R2 (папка `backups/`).
2. Расшифровать: `age -d -i wabio-backup-key.txt -o restore.sql.gz wabio-....sql.gz.age`
3. Распаковать: `gunzip restore.sql.gz` → получится `restore.sql`.
4. Восстанавливать **не в боевую базу**, а в отдельную ветку Neon (например, `restore-test`), чтобы сначала посмотреть данные.
5. Залить: `psql "<строка подключения ветки restore-test>" -f restore.sql`
6. Проверить данные, и только потом решать, что переносить в прод.

## Что проверить после первого запуска

- В Actions зелёная галочка.
- В R2 появился файл `backups/wabio-....sql.gz.age` размером в несколько мегабайт.
- Раз в месяц делать пробное восстановление в `restore-test`. Бэкап, который ни разу не восстанавливали, не считается рабочим.

## Внимание

Копии содержат персональные данные клиентов и их контактов. Их хранение за пределами Neon (Cloudflare) стоит проверить с юристом по Закону РК «О персональных данных и их защите» (см. [wabio-project-status.md](wabio-project-status.md), раздел 2).
