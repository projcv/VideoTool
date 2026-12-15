/**
 * Từ điển chuỗi giao diện tiếng Việt tập trung cho Cartoon Studio.
 * Nhãn miền dữ liệu (bối cảnh, đạo cụ, trang phục, cảm xúc, camera...)
 * tiếp tục đọc trực tiếp từ `src/shared/assets.ts` và `src/styles/registry.ts`.
 */

export const VI = {
  app: {
    brand: 'Cartoon Studio',
    tagline: 'Sản xuất video hoạt hình dọc 9:16',
    renameHint: 'Nhấp để đổi tên dự án',
    saveStates: {
      saved: 'Đã lưu',
      saving: 'Đang lưu…',
      unsaved: 'Chưa lưu',
      error: 'Lỗi lưu',
    },
    actions: {
      guideJson: 'Hướng dẫn JSON',
      runPipeline: 'Chạy trọn quy trình',
      runningPipeline: 'Đang chạy…',
      cancel: 'Hủy',
      retry: 'Thử lại',
      save: 'Lưu lại',
      close: 'Đóng',
      confirm: 'Xác nhận',
      delete: 'Xóa',
      duplicate: 'Nhân đôi',
      undo: 'Hoàn tác',
      redo: 'Làm lại',
      audition: 'Nghe thử',
      importScript: 'Nạp kịch bản',
      exportVideo: 'Xuất video',
      jumpToError: 'Đến chỗ lỗi',
      synthesizeAll: 'Tạo giọng đọc',
      refresh: 'Kiểm tra lại',
      showAdvanced: 'Tùy chọn nâng cao',
      hideAdvanced: 'Thu gọn nâng cao',
      shortcuts: 'Phím tắt',
      showOnboarding: 'Hướng dẫn bắt đầu',
    },
    theme: {
      label: 'Giao diện',
      system: 'Theo hệ thống',
      light: 'Sáng',
      dark: 'Tối',
    },
  },
  nav: {
    journeyTitle: 'Hành trình 5 bước',
    steps: {
      studio: { label: 'Tạo video', shortLabel: 'Tạo' },
      script: { label: 'Kịch bản', shortLabel: 'Kịch bản' },
      characters: { label: 'Tài nguyên', shortLabel: 'Tài nguyên' },
      preview: { label: 'Xem trước', shortLabel: 'Xem' },
      export: { label: 'Xuất video', shortLabel: 'Xuất' },
    },
    badges: {
      pending: 'Chưa làm',
      attention: 'Cần chú ý',
      done: 'Hoàn tất',
    },
  },
  systemBar: {
    title: 'Trạng thái hệ thống',
    allReady: 'Trình xuất video, giọng đọc & máy chủ sẵn sàng',
    expand: 'Chi tiết',
    collapse: 'Thu gọn',
    ffmpeg: {
      label: 'Trình xuất MP4',
      ready: 'Sẵn sàng xuất MP4',
      missing: 'Chưa sẵn sàng xuất MP4 cục bộ',
      fix: 'Hãy cài bộ mã hóa MP4 hệ thống hoặc cấu hình đường dẫn trong môi trường để xuất MP4; tạm thời vẫn xuất được WebM trên trình duyệt.',
    },
    tts: {
      label: 'Giọng đọc cục bộ',
      ready: 'Đã kết nối cục bộ',
      missing: 'Chưa bật giọng đọc cục bộ',
      fix: 'Chưa thấy dịch vụ giọng đọc cục bộ. Hãy chạy start-tts.bat hoặc kiểm tra địa chỉ máy chủ trong bước Tạo video.',
    },
    gemini: {
      label: 'Giọng đọc dự phòng',
      ready: 'Đã cấu hình trực tuyến',
      missing: 'Chưa cấu hình',
      fix: 'Không bắt buộc nếu đã bật giọng đọc cục bộ. Cấu hình khóa trực tuyến nếu muốn dùng giọng đọc dự phòng.',
    },
  },
  onboarding: {
    eyebrow: 'Bắt đầu nhanh',
    title: 'Tạo video hoạt hình dọc 9:16 trong 3 bước rõ ràng',
    subtitle: 'Mọi khung hình, khẩu hình và âm thanh được dựng hoàn toàn tự động và tất định. Bạn có thể thử ngay bằng dự án mẫu hoặc nhập ý tưởng riêng.',
    steps: [
      {
        num: '1',
        title: 'Chọn chủ đề & phong cách',
        desc: 'Nhập ý tưởng video, chọn tổ hợp phong cách 1-chạm và kiểm tra giọng đọc tiếng Việt.',
      },
      {
        num: '2',
        title: 'Lấy & tinh chỉnh kịch bản',
        desc: 'Tải file yêu cầu cho AI, kéo-thả JSON kịch bản về và chỉnh sửa từng cảnh, nhân vật dễ dàng.',
      },
      {
        num: '3',
        title: 'Xem trước & xuất video',
        desc: 'Kiểm tra từng khung hình 9:16 đồng bộ lời thoại, kiểm duyệt chất lượng và xuất MP4 + SRT.',
      },
    ],
    useSample: 'Dùng dự án mẫu ngay',
    startFresh: 'Tự tạo từ ý tưởng của tôi',
    sampleListTitle: 'Hoặc nạp nhanh 1 trong 3 kịch bản mẫu v3.2 (≥ 60 giây):',
  },
  emptyStates: {
    noShotsTitle: 'Chưa có cảnh nào trong kịch bản',
    noShotsDesc: 'Hãy nạp kịch bản JSON từ bước Tạo video hoặc thêm cảnh đầu tiên ngay tại đây.',
    noCharactersTitle: 'Chưa có nhân vật nào',
    noCharactersDesc: 'Thêm nhân vật mới hoặc chọn nhanh từ thư viện 5 mẫu nhân vật Việt Nam 1-chạm.',
    noPreviewTitle: 'Chưa có nội dung để xem trước',
    noPreviewDesc: 'Kịch bản cần có ít nhất 1 cảnh để dựng timeline và hiển thị sân khấu 9:16.',
    noAudioBanner: 'Một số câu thoại chưa có giọng đọc WAV. Bạn vẫn có thể xem trước hình ảnh, hoặc bấm Tạo giọng đọc để nghe đồng bộ đầy đủ.',
  },
  errors: {
    generic: 'Không thể hoàn tất thao tác vì đã xảy ra sự cố không mong muốn. Hãy thử lại hoặc kiểm tra kết nối máy chủ cục bộ.',
    saveFailed: 'Không thể lưu dự án vì máy chủ cục bộ không phản hồi. Hãy kiểm tra lại kết nối và bấm Lưu lại.',
    network: 'Không thể kết nối máy chủ cục bộ vì dịch vụ chưa phản hồi. Hãy kiểm tra máy chủ đang chạy ở cổng 3000 và thử lại.',
  },
} as const;
