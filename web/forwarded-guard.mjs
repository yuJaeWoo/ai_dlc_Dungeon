// 웹 서버가 방문자의 연결을 직접 받는다는 전제에서, 방문자가 보낸 X-Forwarded-For를 버리고
// 연결의 실제 주소로 바꿔 넣는다 (WEB-NFR-54, WP-18).
// Next.js는 이 헤더가 이미 있으면 그대로 넘기므로, 그대로 두면 방문자가 주소를 꾸며 보낼 수 있다.
// 웹 서버 앞에 믿을 수 있는 프록시를 따로 둘 때만 WEB_TRUST_FORWARDED=true로 끈다.
// 쓰는 법: node --import ./forwarded-guard.mjs server.js
import http from "node:http";

const trustForwarded = process.env.WEB_TRUST_FORWARDED === "true";
const originalEmit = http.Server.prototype.emit;

http.Server.prototype.emit = function emit(event, ...args) {
  if (event === "request" && !trustForwarded) {
    const request = args[0];
    const address = request?.socket?.remoteAddress;
    if (request?.headers) {
      if (address) request.headers["x-forwarded-for"] = address;
      else delete request.headers["x-forwarded-for"];
    }
  }
  return originalEmit.call(this, event, ...args);
};
