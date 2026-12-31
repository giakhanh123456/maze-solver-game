# Maze Solver Game — Trò Chơi Giải Mê Cung

Ứng dụng web trò chơi giải mê cung tương tác và trực quan hóa thuật toán (Đồ án **IT301A**), xây dựng bằng **HTML, CSS, JavaScript thuần** (không cần build step, deploy trực tiếp lên GitHub Pages).

> **Link chơi trực tiếp:** *(Cập nhật URL GitHub Pages / Vercel / Netlify của bạn sau khi deploy, ví dụ: `https://<username>.github.io/maze-solver-game/`)*

---

## Hình ảnh minh họa

### Trực quan hóa đường ngắn nhất bằng BFS (21×21, Dark Theme)
![BFS Shortest Path Preview](docs/preview-bfs.png)

### Hiệu ứng lan tỏa theo lớp & khóa nút an toàn (31×31)
![BFS Wave Animation Preview](docs/preview-animation.png)

### Hộp thoại chiến thắng & so sánh với BFS (Light Theme)
![Victory Modal Preview](docs/preview-victory.png)

### Giao diện responsive trên điện thoại (390×844)
<p align="center">
  <img src="docs/preview-mobile.png" alt="Mobile Responsive Preview" width="280" />
</p>

---

## Tính năng nổi bật

- **3 mức độ khó:** `15×15`, `21×21`, `31×31`, kèm nút **Sinh mê cung mới**.
- **Tùy chọn "Thêm vòng lặp":** tạo nhiều lối đi để trực tiếp quan sát đường đi ngắn nhất của **BFS** vượt trội hơn **DFS**.
- **Điều khiển mượt mà đa nền tảng:**
  - Phím mũi tên (`↑ ↓ ← →`) hoặc `WASD` (chặn đi xuyên tường, có phản hồi va tường nhẹ).
  - Click chuột trực tiếp vào ô kề để di chuyển (có viền gợi ý khi rê chuột).
  - Vuốt cảm ứng trực tiếp trên bảng hoặc dùng cụm phím **D-Pad** trên điện thoại/tablet.
- **Undo / Redo bằng Stack:** lưu lịch sử vị trí bước đi, hiển thị kích thước Stack `U` / `R` thời gian thực và đảm bảo không lỗi khi Stack rỗng.
- **Trực quan hóa thuật toán sống động:**
  - **Gợi ý BFS (Queue):** lan tỏa theo từng lớp (wavefront) và vẽ dải đường ngắn nhất màu xanh dương.
  - **Tự giải DFS (Đệ quy):** đi sâu từng nhánh màu tím, đánh dấu các ô **quay lui (backtrack)** màu hồng khi gặp ngõ cụt.
  - Tùy chỉnh bật/tắt animation, kéo thanh tốc độ (`Rất chậm` → `Rất nhanh`).
  - **Khóa nút khi đang chạy animation** để chống xung đột thao tác, kèm nút **Dừng** để hủy an toàn bất cứ lúc nào.
- **Thống kê & Kỷ lục:** đếm số bước, số lần Undo, đồng hồ bấm giờ (bắt đầu từ bước đi đầu tiên), số ô đã duyệt, hiển thị thông báo chiến thắng so sánh với đường ngắn nhất BFS và lưu kỷ lục (`Best Steps / Best Time`) bằng `localStorage`.
- **2 giao diện Sáng / Tối** (*Midnight Cartography* & *Drafting Paper*) + **âm thanh tổng hợp bằng Web Audio API** (không cần file mp3 ngoài).

---

## Phím tắt

| Phím | Chức năng |
| --- | --- |
| `↑ ↓ ← →` hoặc `W A S D` | Di chuyển nhân vật |
| `Z` hoặc `Ctrl + Z` | Hoàn tác bước đi (`Undo` — `Stack.pop()`) |
| `Y` hoặc `Ctrl + Shift + Z` | Làm lại bước đi (`Redo`) |
| `R` | Chơi lại mê cung hiện tại |
| `N` | Sinh mê cung mới |
| `B` | Chạy gợi ý đường ngắn nhất **BFS** |
| `G` | Chạy tự giải đệ quy **DFS** |
| `Esc` | Đóng hộp thoại chiến thắng / Hủy hiệu ứng đang chạy |

---

## Áp dụng Cấu trúc dữ liệu & Thuật toán

Mỗi phần lõi được tách thành module độc lập (tương thích cả trình duyệt lẫn Node.js để chạy unit test dễ dàng):

### 1. Đệ quy (Backtracking) — `js/maze.js` & `js/solver.js`
- **`generateMaze(size)`:** khởi tạo lưới 2 chiều toàn tường (`1`), bắt đầu từ ô `S (1, 1)` và gọi đệ quy `carveFrom(row, col)`. Ở mỗi bước, hàm xáo trộn ngẫu nhiên 4 hướng cách 2 ô, phá bức tường ở giữa nếu ô đích chưa thăm rồi tiếp tục đệ quy. Khi không còn hướng hợp lệ, hàm tự quay lui — đảm bảo sinh ra **mê cung hoàn hảo** (mọi ô đường đi liên thông, luôn có đường từ `S` đến `E`, không tạo vòng lặp trừ khi bật tùy chọn *Thêm vòng lặp*).
- **`solveDFS(grid, start, end)`:** duyệt sâu theo đệ quy `dfs(row, col, depth)`, đẩy ô vào nhánh hiện tại khi đi tới và rút khỏi nhánh (`pop`) khi gặp ngõ cụt. Hàm trả về cả `trace` xen kẽ giữa sự kiện `visit` và `backtrack` để vẽ trực quan quá trình đi sâu và quay lui.

### 2. Stack (LIFO) — `js/stack.js`
- Lớp `MoveStack` cài đặt đầy đủ `push()`, `pop()`, `peek()`, `isEmpty()`, `size`, `clear()`, `toArray()`.
- Lớp `MoveHistory` dùng **2 Stack** (`undoStack` và `redoStack`):
  - Khi di chuyển tiến: `undoStack.push(vị_trí_cũ)` và xóa `redoStack`.
  - Khi **Undo**: `undoStack.pop()` (trả về `null` an toàn nếu rỗng, không phát sinh lỗi) và đẩy vị trí hiện tại sang `redoStack`.
  - Khi **Redo**: `redoStack.pop()` và đẩy ngược lại vào `undoStack`.
  - Số bước đi hiện tại luôn khớp chính xác với `undoStack.size`.

### 3. Queue (FIFO) — `js/solver.js`
- Lớp `Queue` dùng chỉ số đầu `_head` (dọn mảng theo đợt để đảm bảo độ phức tạp `dequeue()` trung bình **O(1)** thay vì `Array.shift()` O(n)).
- **`solveBFS(grid, start, end)`:** đưa điểm `S` vào `Queue`, lần lượt lấy ô đầu hàng đợi để mở rộng 4 ô kề hợp lệ và lưu cha trong mảng `parent`. Vì mọi cạnh đều có trọng số bằng 1 và Queue xử lý theo đúng thứ tự khoảng cách tăng dần, ô `E` khi được lấy ra lần đầu luôn đảm bảo là **đường đi ngắn nhất**.

### So sánh nhanh BFS và DFS

| Tiêu chí | BFS (`Queue`) | DFS (`Đệ quy`) |
| --- | --- | --- |
| Cấu trúc dữ liệu | Hàng đợi (FIFO) | Ngăn xếp lời gọi đệ quy (LIFO) |
| Đảm bảo đường ngắn nhất | **Có** (luôn tối ưu: `BFS ≤ DFS`) | Không (phụ thuộc thứ tự rẽ nhánh) |
| Độ phức tạp thời gian | `O(V + E)` | `O(V + E)` |
| Độ phức tạp không gian | `O(V)` | `O(V)` (call stack) |

*(Với `V` là số ô đi được và `E` là số cạnh nối 2 ô kề.)*

---

## Cấu trúc thư mục

```text
Maze Solver Game/
├── index.html               # Giao diện chính (HTML5 ngữ nghĩa, tiếng Việt)
├── package.json             # Script chạy kiểm thử và server local
├── css/
│   └── styles.css           # Design system (Dark/Light theme, responsive, D-pad)
├── js/
│   ├── maze.js              # Biểu diễn mảng 2D & sinh mê cung bằng đệ quy Backtracking
│   ├── stack.js             # Cấu trúc MoveStack & MoveHistory (Undo / Redo)
│   ├── solver.js            # Queue, solveBFS, solveDFS & validatePath
│   ├── storage.js           # Lưu cài đặt và kỷ lục qua localStorage (có chống lỗi)
│   ├── audio.js             # Âm thanh hiệu ứng tổng hợp bằng Web Audio API
│   ├── renderer.js          # Vẽ <canvas> HiDPI, cache nền offscreen, hiệu ứng mượt
│   └── app.js               # Điều phối game, khóa nút khi animating, phím tắt, modal
├── tests/
│   └── algorithms.test.js   # Bộ unit test & kiểm thử case biên (node:test)
└── docs/                    # Ảnh chụp minh họa phục vụ README
```

---

## Cách chạy tại máy (Local)

Dự án viết bằng HTML/CSS/JS thuần với script chuẩn không phụ thuộc ES module CORS nên có **3 cách chạy**:

1. **Đơn giản nhất:** Mở trực tiếp file `index.html` bằng trình duyệt (Chrome, Edge, Firefox, Safari).
2. **Dùng Node.js (nếu có):**
   ```bash
   npm start
   ```
   Rồi mở `http://localhost:4173`.
3. **Dùng Live Server (VS Code):** Cài extension Live Server → chuột phải `index.html` → **Open with Live Server**.

---

## Chạy kiểm thử tự động (Unit Tests)

Yêu cầu Node.js >= 18 (dùng trực tiếp `node:test`, không cần cài thêm package):

```bash
npm test
```

Bộ kiểm thử (`13` test cases) xác minh:
- Kích thước mê cung hợp lệ, biên tường kín, chỉ chứa `0`/`1`, mở `S` và `E`.
- **75 mê cung ngẫu nhiên** ở cả `15×15`, `21×21`, `31×31` đều có đường đi từ `S` đến `E` và thỏa tính chất cây (`|E| = |V| - 1`).
- Mê cung có vòng lặp (`braidRatio > 0`) luôn giải được và `BFS ≤ DFS`.
- Trường hợp biên: `Undo` khi `Stack` rỗng không lỗi, `Redo` bị xóa khi rẽ nhánh mới, `Queue` FIFO sau nhiều chu kỳ nén mảng, `start === end`, mê cung không có lời giải, và chứng minh **BFS ngắn hơn DFS rõ rệt** trên mê cung có vòng lặp.

---

## Hướng dẫn đưa lên GitHub & Deploy miễn phí

### 1. Đẩy code lên GitHub
```bash
git remote add origin https://github.com/<username>/<repo-name>.git
git push -u origin main
```

### 2. Deploy với GitHub Pages (khuyến nghị)
1. Mở repository trên GitHub → chọn tab **Settings**.
2. Vào mục **Pages** ở thanh bên trái.
3. Ở phần **Build and deployment**, chọn **Deploy from a branch** → nhánh `main` → thư mục `/ (root)` → **Save**.
4. Chờ 1–2 phút để GitHub cấp URL trực tuyến (ví dụ `https://<username>.github.io/<repo-name>/`).

*(Ngoài ra có thể kết nối trực tiếp repo vào **Vercel** hoặc **Netlify** với cấu hình static site mặc định — không cần lệnh build.)*
