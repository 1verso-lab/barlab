# CURRENT.md — Task đang làm

> Chỉ ghi **1 việc duy nhất** khi ở Lock-in Mode. Xong việc & merge vào `main` thì dọn trống file này.

- **Task:** Tối ưu không gian viết lời iPad, thu gọn dock Beat còn 1 hàng + tùy chọn ẩn/hiện toàn bộ
- **Nhánh:** `feat/ipad-writing-space-and-collapsible-dock`
- **Mục tiêu:** Thêm ẩn/hiện toàn bộ thanh Beat/Transport trên iPad (`ipadDockHidden`), rút `IpadTransportBar` còn 1 hàng `56px` + menu `⋯`, ẩn `WaveformToolbar` 18 nút & `SectionEditorBar` sau nút `Chỉnh nhịp`, bỏ trùng lặp hàng nút `[-4s | 4 | +4s]` trên `BlockCard` iPad và thêm thanh nhảy section trên đầu trang viết lời.
- **File dự kiến chạm:** `src/components/beat/{WaveformCanvas,BeatDock}.tsx`, `src/components/ipad/{IpadTransportBar,IpadPencilPalette}.tsx`, `src/components/editor/{LyricEditor,BlockCard,BlockLineRow}.tsx`, `src/index.css`, `src/App.tsx`, `docs/modules/{ipad-studio,beat-engine}.md`, `docs/tasks/CURRENT.md`
- **Tiêu chí xong:** `npm run check` xanh, `IpadTransportBar.tsx <= 200`, `IpadPencilPalette.tsx <= 350`, `BlockLineRow.tsx <= 310`, merge `main`, dọn trống `CURRENT.md`, push & deploy.
- **KHÔNG làm trong task này:** Không sửa `TransportBar.tsx` desktop hay thuật toán Beat Grid.
