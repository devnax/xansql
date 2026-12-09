import { SUBSCRIBE } from "../XQLField";
import XQLString from "../XQLString";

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
