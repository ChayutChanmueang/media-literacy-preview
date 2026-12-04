import { describe, it, expect } from "vitest";
import {
  extractYoutubeId,
  resolveVideo,
  getVideoByLessonId,
  isVideoSkipped,
  getOrderedLessonIds,
  getFreeModeVideoIds,
  type VideoRecord,
} from "@/lib/videos";

describe("extractYoutubeId", () => {
  it("accepts a raw 11-character video id", () => {
    expect(extractYoutubeId("GYZJsM7sOKU")).toBe("GYZJsM7sOKU");
  });

  it("parses watch, shorts, youtu.be, and embed URLs", () => {
    expect(extractYoutubeId("https://www.youtube.com/watch?v=sQbYRUQKJKI")).toBe("sQbYRUQKJKI");
    expect(extractYoutubeId("https://www.youtube.com/shorts/9l5Ro9NEoeg")).toBe("9l5Ro9NEoeg");
    expect(extractYoutubeId("https://youtu.be/GYZJsM7sOKU")).toBe("GYZJsM7sOKU");
    expect(extractYoutubeId("https://www.youtube.com/embed/GYZJsM7sOKU")).toBe("GYZJsM7sOKU");
    expect(extractYoutubeId("https://m.youtube.com/watch?v=sQbYRUQKJKI")).toBe("sQbYRUQKJKI");
  });

  it("returns null for empty or non-YouTube values", () => {
    expect(extractYoutubeId("")).toBeNull();
    expect(extractYoutubeId("https://example.com/video.mp4")).toBeNull();
  });
});

describe("resolveVideo source picking", () => {
  const base: VideoRecord = {
    lessonId: "topic-x",
    lessonNum: "บทที่ X",
    title: "ตัวอย่าง",
    youtube: "https://youtu.be/GYZJsM7sOKU",
    s3: "https://minio.example.com/bucket/clip.mp4",
  };

  it("plays S3 when play is s3 even if YouTube exists", () => {
    const resolved = resolveVideo({ ...base, play: "s3" });
    expect(resolved.play).toBe("s3");
    expect(resolved.s3Url).toContain("clip.mp4");
    expect(resolved.youtubeId).toBe("GYZJsM7sOKU");
  });

  it("plays YouTube when play is youtube even if S3 exists", () => {
    const resolved = resolveVideo({ ...base, play: "youtube" });
    expect(resolved.play).toBe("youtube");
    expect(resolved.youtubeId).toBe("GYZJsM7sOKU");
  });

  it("defaults to S3 when both links exist and play is omitted", () => {
    const resolved = resolveVideo(base);
    expect(resolved.play).toBe("s3");
  });

  it("falls back to YouTube when play is s3 but s3 is empty", () => {
    const resolved = resolveVideo({ ...base, play: "s3", s3: "" });
    expect(resolved.play).toBe("youtube");
    expect(resolved.youtubeId).toBe("GYZJsM7sOKU");
  });
});

describe("videos.json catalog", () => {
  it("resolves known lessons from the local db", () => {
    const topic1 = getVideoByLessonId("topic-1");
    expect(topic1.play).toBe("youtube");
    expect(topic1.youtubeId).toBe("5w2QZZtBC8s");

    const topic6 = getVideoByLessonId("topic-6");
    expect(topic6.youtubeId).toBe("6SajSQA-1Vo");

    const topic3 = getVideoByLessonId("topic-3");
    expect(topic3.play).toBe("youtube");
    expect(topic3.youtubeId).toBe("sQbYRUQKJKI");
    expect(topic3.showClipIntro).toBe(true);
  });

  it("keeps current skip flags for unfinished clips", () => {
    expect(isVideoSkipped("topic-1")).toBe(false);
    expect(isVideoSkipped("topic-2")).toBe(true);
    expect(isVideoSkipped("topic-6")).toBe(false);
    expect(isVideoSkipped("topic-5")).toBe(true);
    expect(isVideoSkipped("topic-3")).toBe(false);
  });

  it("falls back to topic-1 for unknown lesson ids", () => {
    expect(getVideoByLessonId("unknown-lesson").lessonId).toBe("topic-1");
  });

  it("lists free-mode-only clips in free mode but not in the facilitator order", () => {
    const freeMode = getFreeModeVideoIds();
    expect(freeMode[0]).toBe("mv-stop-think-ask-act");
    expect(freeMode.slice(-6)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `drama-ep-${n}`));

    const facilitator = getOrderedLessonIds();
    expect(facilitator).toEqual(["topic-1", "topic-2", "topic-6", "topic-5", "topic-3"]);
  });

  it("gives every free-mode clip one of the 3 video categories", () => {
    const categoryOf = (id: string) => getVideoByLessonId(id).category?.label;
    expect(categoryOf("mv-stop-think-ask-act")).toBe("มิวสิควิดีโอ");
    expect(categoryOf("topic-1")).toBe("รู้ทันสื่อ รู้ทันเอไอ");
    expect(categoryOf("topic-6")).toBe("รู้ทันสื่อ รู้ทันเอไอ");
    expect(categoryOf("topic-3")).toBe("รู้ทันสื่อ รู้ทันเอไอ");
    for (let n = 1; n <= 6; n++) expect(categoryOf(`drama-ep-${n}`)).toBe("รู้ทันภัยหลอกลวงออนไลน์");
    const shown = getFreeModeVideoIds().map((id) => getVideoByLessonId(id)).filter((v) => !v.skip);
    expect(shown.every((v) => v.category && v.category.bg && v.category.edge)).toBe(true);
  });

  it("resolves the drama episodes to playable YouTube clips", () => {
    expect(getVideoByLessonId("drama-ep-1").youtubeId).toBe("7_9G6HSwXO4");
    expect(getVideoByLessonId("drama-ep-6").youtubeId).toBe("UdH4iidRh6Y");
    expect(isVideoSkipped("drama-ep-3")).toBe(false);
  });
});

describe("resolveVideo thumbnails", () => {
  const base: VideoRecord = {
    lessonId: "topic-x",
    lessonNum: "บทที่ X",
    title: "ตัวอย่าง",
    youtube: "https://www.youtube.com/shorts/9l5Ro9NEoeg",
  };

  it("tries the thumbnail from videos.json first, then the YouTube thumbnail", () => {
    const resolved = resolveVideo({ ...base, thumbnail: " /images/lessons/thumbnails/topic-x.jpg " });
    expect(resolved.thumbnailUrls).toEqual([
      "/images/lessons/thumbnails/topic-x.jpg",
      "https://i.ytimg.com/vi/9l5Ro9NEoeg/hqdefault.jpg",
    ]);
  });

  it("uses only the YouTube thumbnail when no thumbnail is set", () => {
    expect(resolveVideo(base).thumbnailUrls).toEqual(["https://i.ytimg.com/vi/9l5Ro9NEoeg/hqdefault.jpg"]);
  });

  it("is empty for an S3-only clip without a thumbnail", () => {
    const resolved = resolveVideo({ ...base, youtube: "", s3: "https://minio.example.com/bucket/clip.mp4" });
    expect(resolved.thumbnailUrls).toEqual([]);
  });
});
