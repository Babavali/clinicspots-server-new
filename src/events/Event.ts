import EventEmitter from "events";

type EmailData = {
  from: string;
  to: string;
  subject: string;
  html: string;
};
export default class Event {
  constructor(data: EmailData) {
    const emitter = new EventEmitter();
    emitter.on("event", this.listener);
    emitter.emit("event", data);
  }
  listener(_data: EmailData) {
    throw new Error("Method not implemented.");
  }
}
