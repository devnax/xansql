import XQLFile from "../XQLFile.js";

class XQLPhoto extends XQLFile {
  constructor(maxSizeBytes = 2 * 1024 * 1024) {
    super(maxSizeBytes);
    this.mime(["image/jpeg", "image/png", "image/webp", "image/gif"]);
  }
}

export default XQLPhoto;
