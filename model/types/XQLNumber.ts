import XQLField from "./XQLField";

class XQLNumber extends XQLField {
  min(value: number) {
    this.subscribe("min", (val: any, field) => {
      if (val < value) {
        throw new Error(`Value must be greater than ${value}`);
      }
    });
    return this;
  }

  max(value: number) {
    this.subscribe("max", (val: any, field) => {
      if (val > value) {
        throw new Error(`Value must be less than ${value}`);
      }
    });
    return this;
  }

  index() {
    this.subscribe("index", (val: any, field) => {
      // Implement index logic here if needed
    });
    return this;
  }
}

export default XQLNumber;
