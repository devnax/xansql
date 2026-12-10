import { SUBSCRIBE } from "../XQLField.js";
import XQLString from "../XQLString.js";

class XQLUrl extends XQLString {
  constructor() {
    super();
    this[SUBSCRIBE]("url", (val, field) => {
      try {
        new URL(val);
      } catch {
        throw new Error(`${field ?? "Value"} must be a valid URL`);
      }
    });
  }
}

export default XQLUrl;
