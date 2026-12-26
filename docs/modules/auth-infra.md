# Module: Auth, Sync & Infra

## Phạm vi
Cổng đăng nhập mời riêng (`AuthGateScreen`): user đầu tiên thành `owner`, người sau bắt buộc có mã mời `BAR-XXXXXX`. Hỗ trợ Passcode (PBKDF2-SHA256) và Magic Link (KV token). Cài đặt OpenRouter API Key cục bộ. Đồng bộ D1 & R2.

## File chính
- `src/components/auth/AuthGateScreen.tsx` — Khóa ứng dụng toàn màn hình kiểu Lumiere
- `src/components/auth/AuthModal.tsx` — 3 tab `Tài khoản`, `Mã mời`, `Cài đặt AI`
- `src/components/tools/SyncExportPanel.tsx` — Export `.txt`/`.md`/`.json` & sync thủ công
- `src/lib/sync.ts` — `fetchHealth`, `fetchMe`, `pushSync`, `pullSync`, `mergeByUpdatedAt`
- `functions/api/_shared.ts` — Auth/session helpers, JSON response helpers
- `functions/api/auth/{passcode,magic-link,me,logout,invites}.ts`
- `functions/api/sync.ts`, `functions/api/health.ts`
- `functions/api/beats/[key].ts`, `functions/api/memos/[key].ts` (R2, beat ≤ 50MB)
- `migrations/0001_init.sql` .. `0003_collab_and_demos.sql`

## Lưu ý Deploy
- Không thêm `"observability"` vào `wrangler.jsonc`.
- Kiểm tra bindings tại `/api/health`.
- Chạy `npm run db:migrate:remote` sau khi thêm migration mới.
