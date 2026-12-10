import XQLString from "../XQLString.js";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

class XQLSlug extends XQLString {
  constructor() {
    super();
    this.regex(SLUG_REGEX, "Invalid slug format");
  }
}

export default XQLSlug;
