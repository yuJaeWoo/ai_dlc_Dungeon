import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  // /api를 넘길 때의 시간 제한. 세션 시작은 첫 서술을 기다리므로 길다 (WEB-NFR-57)
  // agentUpgrade와 agentRules: 개발 서버가 저장소에 AGENTS.md를 만들어 넣지 않게 한다 (둘 다 꺼야 한다)
  experimental: { proxyTimeout: 125_000, agentUpgrade: false },
  agentRules: false,
};

export default config;
