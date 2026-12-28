import { run } from "./search";
self.onmessage = ({ data }) => {
  try {
    self.postMessage(run(data, (n) => self.postMessage(n)));
  } catch (e) {
    self.postMessage({ error: String(e) });
  }
};
