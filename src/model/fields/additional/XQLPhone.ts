import XQLString from "../XQLString.js";

const PHONE_REGEX = /^\+?[0-9]{7,15}$/;

class XQLPhone extends XQLString {
  constructor() {
    super();
    this.min(7).max(15).regex(PHONE_REGEX, "Invalid phone number format");
  }
}

export default XQLPhone;
