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
      importScript: 'Nhập .vscript.md / .json',
      copySkillBundle: 'Copy Skill + Tài sản cho Agent',
      exportVideo: 'Xuất video',
      jumpToError: 'Đến chỗ lỗi',
      synthesizeAll: 'Tạo giọng đọc',
      refresh: 'Kiểm tra lại',
      showAdvanced: 'Tùy chọn nâng cao',
      hideAdvanced: 'Thu gọn nâng cao',
      shortcuts: 'Phím tắt',
      showOnboarding: 'Hướng dẫn bắt đầu',
      newSession: 'Phiên mới / Đổi thể loại',
      skillAndSample: 'Skill & Mẫu',
      assetVaultLink: 'Kho tài nguyên dùng lại',
    },
    theme: {
      label: 'Giao diện',
      system: 'Theo hệ thống',
      light: 'Sáng',
      dark: 'Tối',
    },
  },
  nav: {
    journeyTitle: 'Quy trình 4 bước',
    steps: {
      script: { label: '1. Kịch bản', shortLabel: 'Kịch bản' },
      characters: { label: '2. Tài nguyên', shortLabel: 'Tài nguyên' },
      preview: { label: '3. Xem trước', shortLabel: 'Xem trước' },
      export: { label: '4. Xuất video', shortLabel: 'Xuất video' },
    },
    badges: {
      pending: 'Chưa làm',
      attention: 'Cần chú ý',
      done: 'Hoàn tất',
    },
  },
  launcher: {
    confirmNewSessionTitle: 'Bắt đầu phiên sản xuất mới?',
    confirmNewSessionBody:
      'Phiên làm việc hiện tại sẽ được dọn sạch để quay về chọn gói phong cách mới. Các nhân vật, bối cảnh và đạo cụ đã lưu trong Kho tài nguyên dùng lại vẫn được giữ nguyên.',
  },
  systemBar: {
    title: 'Trạng thái hệ thống',
    allReady: 'Trình xuất video & giọng đọc cục bộ sẵn sàng',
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
      fix: 'Chưa thấy dịch vụ giọng đọc cục bộ. Hãy chạy start-tts.bat rồi bấm Kiểm tra lại ngay tại đây.',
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
    noShotsDesc: 'Hãy nhập tệp .vscript.md / .json từ Agent hoặc thêm cảnh đầu tiên ngay tại đây.',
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
