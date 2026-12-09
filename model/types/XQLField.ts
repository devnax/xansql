class XQLField {
  private subscribers = new Map<
    string,
    (value: unknown, field?: string) => void
  >();
  default() {}
  validate(value: unknown, field?: string) {
    for (const subscriber of this.subscribers.values()) {
      subscriber(value, field);
    }
  }
  protected subscribe(
    name: string,
    callback: (value: unknown, field?: string) => void,
  ) {
    this.subscribers.set(name, callback);
  }
}
export default XQLField;
