// 저장소 전체의 코드 검사 규칙.
// 패키지 경계와 엔진의 결정성(CORE-NFR-2, 3, 17, 18)을 여기서 강제한다.
import js from "@eslint/js";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

// 엔진에서 쓸 수 없는 전역. 같은 입력에 같은 출력을 내야 하기 때문이다.
const ENGINE_RESTRICTED_GLOBALS = [
  { name: "Date", message: "엔진은 시각을 읽지 않는다 (CORE-NFR-2)." },
  { name: "performance", message: "엔진은 시각을 읽지 않는다 (CORE-NFR-2)." },
  { name: "process", message: "엔진은 환경을 읽지 않는다 (CORE-NFR-2)." },
  { name: "crypto", message: "난수는 dice/crypto-dice.ts에서만 쓴다 (CORE-NFR-3)." },
];

const ENGINE_RESTRICTED_PROPERTIES = [
  { object: "Math", property: "random", message: "주사위는 주입받는다 (CORE-NFR-3)." },
  { object: "Math", property: "trunc", message: "내림은 Math.floor만 쓴다 (CORE-NFR-5)." },
  { object: "Math", property: "round", message: "내림은 Math.floor만 쓴다 (CORE-NFR-5)." },
];

const TOP_LEVEL_LET = {
  selector:
    "Program > VariableDeclaration[kind='let'], Program > ExportNamedDeclaration > VariableDeclaration[kind='let']",
  message: "모듈 수준의 바뀌는 변수를 두지 않는다 (CORE-NFR-2).",
};

// api는 다른 패키지의 내부 경로를 가져오지 않는다
const API_RESTRICTED_IMPORTS = [
  {
    regex: "^@aidlc-dungeon/(shared|engine)/",
    message: "shared와 engine은 공개된 입구로만 쓴다.",
  },
  { regex: "(^|/)(shared|engine)/(src|dist)/", message: "shared와 engine은 패키지 이름으로 쓴다." },
];

// ----- web (WP-19, WP-23) -----

// web은 shared만 쓴다. 다른 패키지의 내부 경로도 쓰지 않는다 (WEB-NFR-74)
const WEB_PACKAGE_IMPORTS = [
  {
    regex: "^@aidlc-dungeon/(engine|api)($|/)",
    message: "web은 shared만 가져다 쓴다 (W-BOUND-2).",
  },
  { regex: "^@aidlc-dungeon/shared/", message: "shared는 공개된 입구로만 쓴다." },
  { regex: "(^|/)(shared|engine|api)/(src|dist)/", message: "다른 패키지는 이름으로 쓴다." },
];
const WEB_THREE_IMPORT = {
  regex: "^three($|/)",
  message: "three는 features/play/dice의 그리기 파일에서만 쓴다 (WP-8, WP-10).",
};

// 브라우저의 저장소와 W7 밖의 통신 (WEB-NFR-45, 47, 75)
const WEB_STORAGE_GLOBALS = ["localStorage", "sessionStorage", "indexedDB"].map((name) => ({
  name,
  message: "브라우저의 저장소를 쓰지 않는다 (WP-19).",
}));
const WEB_NETWORK_GLOBALS = ["fetch", "XMLHttpRequest", "WebSocket", "EventSource"].map((name) => ({
  name,
  message: "통신은 src/api(W7)에서만 한다 (W-BOUND-3).",
}));
const WEB_RESTRICTED_PROPERTIES = [
  { object: "document", property: "cookie", message: "화면은 쿠키를 읽거나 쓰지 않는다 (WP-19)." },
  { object: "navigator", property: "sendBeacon", message: "통신은 src/api(W7)에서만 한다." },
  ...["localStorage", "sessionStorage", "indexedDB"].map((property) => ({
    object: "window",
    property,
    message: "브라우저의 저장소를 쓰지 않는다 (WP-19).",
  })),
  { object: "window", property: "fetch", message: "통신은 src/api(W7)에서만 한다." },
];
const WEB_NO_RAW_HTML = {
  selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
  message: "글을 HTML로 넣지 않는다 (W-PLAY-7, WP-19).",
};

// 기능 폴더는 서로 가져다 쓰지 않는다. features/sheet만 예외다 (WP-23)
const WEB_FEATURES = [
  "landing",
  "auth",
  "home",
  "characters",
  "adventures",
  "credential",
  "play",
  "sheet",
];
const webFeatureBoundary = (feature) => ({
  files: [`web/src/features/${feature}/**/*.{ts,tsx}`],
  ignores: ["web/src/features/play/dice/DiceCanvas.tsx", "web/src/features/play/state/**"],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          ...WEB_PACKAGE_IMPORTS,
          WEB_THREE_IMPORT,
          {
            regex: `^@/features/(?!${feature}/${feature === "sheet" ? "" : "|sheet/"})`,
            message:
              "기능 폴더끼리 가져다 쓰지 않는다. 함께 쓰는 것은 features/sheet에 둔다 (WP-23).",
          },
          { regex: "^@/app/", message: "app/은 기능을 잇기만 한다. 거꾸로 가져다 쓰지 않는다." },
        ],
      },
    ],
  },
});

const NODE_BUILTINS = ["node:*", "fs", "path", "os", "crypto", "child_process", "http", "https"];

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/coverage/**",
      "**/node_modules/**",
      "**/.next/**",
      "web/next-env.d.ts",
      "web/test-results/**",
      "web/playwright-report/**",
      "api/src/generated/**",
      "aidlc-docs/**",
      ".aidlc-rule-details/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ["eslint.config.js"],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
    },
  },
  {
    // 설정 파일과 검사 스크립트는 타입 정보 없이 검사한다
    files: ["eslint.config.js", "scripts/**/*.mjs", "web/*.mjs", "web/e2e/*.mjs"],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      // 타입 정보를 쓰지 않으므로 프로젝트에 넣지 않는다 (disableTypeChecked의 설정을 그대로 둔다)
      ...tseslint.configs.disableTypeChecked.languageOptions,
      globals: { console: "readonly", process: "readonly", URL: "readonly" },
    },
  },
  {
    // shared: 아무것도 가져다 쓰지 않는다
    files: ["shared/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { regex: "^[^.]", message: "shared는 다른 패키지를 가져다 쓰지 않는다 (CORE-NFR-18)." },
          ],
        },
      ],
    },
  },
  {
    // engine: shared와 zod만 쓴다. 바깥 세계를 읽지 않는다
    files: ["engine/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\.|@aidlc-dungeon/shared$|zod$)",
              message: "engine은 shared와 zod만 가져다 쓴다 (CORE-NFR-18).",
            },
          ],
        },
      ],
      "no-restricted-globals": ["error", ...ENGINE_RESTRICTED_GLOBALS],
      "no-restricted-properties": ["error", ...ENGINE_RESTRICTED_PROPERTIES],
      "no-restricted-syntax": ["error", TOP_LEVEL_LET],
    },
  },
  {
    // 난수를 쓸 수 있는 유일한 파일
    files: ["engine/src/dice/crypto-dice.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\.|@aidlc-dungeon/shared$|zod$|node:crypto$)",
              message: "주사위 구현은 node:crypto만 추가로 쓸 수 있다 (CORE-NFR-3).",
            },
          ],
        },
      ],
    },
  },
  {
    // 화면용 변환: 보여 줄 필드만 골라 담는다 (HIDE-9)
    files: ["engine/src/visible/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        TOP_LEVEL_LET,
        {
          selector: "ObjectExpression > SpreadElement",
          message: "화면용 변환에서는 객체를 펼쳐 넣지 않는다 (HIDE-9).",
        },
        {
          selector: "UnaryExpression[operator='delete']",
          message: "화면용 변환에서는 필드를 지우는 방식을 쓰지 않는다 (HIDE-9).",
        },
      ],
    },
  },
  {
    // api: 다른 패키지는 공개된 입구로만 쓴다. 환경 변수는 config/에서만 읽는다 (AP-21, AP-25)
    files: ["api/src/**/*.ts"],
    rules: {
      // NestJS의 모듈은 데코레이터만 붙은 빈 클래스다
      "@typescript-eslint/no-extraneous-class": ["error", { allowWithDecorator: true }],
      "no-restricted-imports": ["error", { patterns: API_RESTRICTED_IMPORTS }],
      "no-restricted-properties": [
        "error",
        { object: "process", property: "env", message: "환경 변수는 config/에서만 읽는다." },
      ],
    },
  },
  {
    files: ["api/src/config/**/*.ts"],
    rules: { "no-restricted-properties": "off" },
  },
  {
    // 업무 코드는 LLM SDK와 데이터베이스 클라이언트를 직접 쓰지 않는다
    files: [
      "api/src/gm/**/*.ts",
      "api/src/session/**/*.ts",
      "api/src/character/**/*.ts",
      "api/src/auth/**/*.ts",
      "api/src/credential/**/*.ts",
      "api/src/content/**/*.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...API_RESTRICTED_IMPORTS,
            {
              regex: "^@anthropic-ai/|^@prisma/|/generated/prisma/",
              message: "LLM은 llm/, 데이터베이스는 persistence/를 거쳐 쓴다.",
            },
          ],
        },
      ],
    },
  },
  {
    // 맥락 조립, 장면 추적, 서술용 결과는 순수 함수다 (AP-9, AP-12)
    files: [
      "api/src/gm/context/**/*.ts",
      "api/src/gm/scene-tracker.ts",
      "api/src/gm/narration-brief.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...API_RESTRICTED_IMPORTS,
            {
              regex:
                "^@nestjs/|^@anthropic-ai/|^@prisma/|/generated/prisma/|^node:|/persistence/|/common/clock",
              message: "이 파일은 순수 함수만 둔다. 프레임워크, 저장소, 시계를 쓰지 않는다.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "Date", message: "맥락 조립은 시각을 읽지 않는다 (AP-9)." },
        { name: "crypto", message: "맥락 조립은 난수를 쓰지 않는다 (AP-9)." },
      ],
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "맥락 조립은 난수를 쓰지 않는다 (AP-9)." },
        { object: "process", property: "env", message: "환경 변수는 config/에서만 읽는다." },
      ],
    },
  },
  {
    // api의 테스트와 실행 스크립트
    files: ["api/test/**/*.ts", "api/evals/**/*.ts", "api/*.ts"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/no-extraneous-class": ["error", { allowWithDecorator: true }],
    },
  },
  {
    // 테스트: Node 내장 모듈 금지만 유지한다
    files: ["engine/tests/**/*.ts", "engine/vitest.config.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: NODE_BUILTINS }],
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
  {
    // web 전체: React의 규칙, 접근성, 금지 규칙 (WP-19)
    files: ["web/src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks, "jsx-a11y": jsxA11y },
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: {
      ...jsxA11y.flatConfigs.recommended.rules,
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      // autoFocus는 쓰지 않는다. 초점은 PageTitle과 창이 옮긴다 (WP-15)
      "jsx-a11y/no-autofocus": "error",
      "no-console": "error",
      "no-restricted-imports": ["error", { patterns: [...WEB_PACKAGE_IMPORTS, WEB_THREE_IMPORT] }],
      "no-restricted-globals": ["error", ...WEB_STORAGE_GLOBALS, ...WEB_NETWORK_GLOBALS],
      "no-restricted-properties": ["error", ...WEB_RESTRICTED_PROPERTIES],
      "no-restricted-syntax": ["error", WEB_NO_RAW_HTML],
      // 이벤트 처리기에 비동기 함수를 그대로 넘기는 것은 React에서 흔한 모양이다
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
    },
  },
  ...WEB_FEATURES.map(webFeatureBoundary),
  {
    // ui/, api/, lib/는 기능을 모른다. lib/는 ui/와 api/도 모른다 (WP-23)
    files: ["web/src/ui/**/*.{ts,tsx}", "web/src/api/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...WEB_PACKAGE_IMPORTS,
            WEB_THREE_IMPORT,
            { regex: "^@/(features|app)/", message: "ui/와 api/는 기능을 모른다 (WP-23)." },
          ],
        },
      ],
    },
  },
  {
    files: ["web/src/lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...WEB_PACKAGE_IMPORTS,
            WEB_THREE_IMPORT,
            {
              regex: "^@/(features|app|ui|api)/",
              message: "lib/는 순수한 도움 함수만 둔다 (WP-23).",
            },
          ],
        },
      ],
    },
  },
  {
    // W7: 통신을 하는 유일한 곳 (W-BOUND-3)
    files: ["web/src/api/**/*.{ts,tsx}"],
    rules: { "no-restricted-globals": ["error", ...WEB_STORAGE_GLOBALS] },
  },
  {
    // 상태를 바꾸는 함수와 주사위의 계획·기하는 순수하다 (WP-1, WP-8)
    files: [
      "web/src/features/play/state/**/*.ts",
      "web/src/features/play/dice/rollPlan.ts",
      "web/src/features/play/dice/diceGeometry.ts",
    ],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...WEB_PACKAGE_IMPORTS,
            {
              regex: "^(react|react-dom|next|three|radix-ui|@tanstack/)($|/)|^@/(app|ui|api)/",
              message: "이 파일은 순수한 함수만 둔다. 화면, 통신, 그리기를 모른다 (WP-1, WP-8).",
            },
            {
              regex: "^@/features/(?!play/|sheet/)",
              message: "기능 폴더끼리 가져다 쓰지 않는다 (WP-23).",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        ...WEB_STORAGE_GLOBALS,
        ...WEB_NETWORK_GLOBALS,
        ...["window", "document", "navigator", "Date", "performance", "setTimeout"].map((name) => ({
          name,
          message: "이 파일은 시계와 브라우저를 읽지 않는다 (WP-1).",
        })),
      ],
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "난수는 밖에서 받는다 (WP-9)." },
      ],
    },
  },
  {
    // 입체 주사위를 그리는 파일. three를 쓸 수 있는 유일한 곳이다 (WP-8)
    files: ["web/src/features/play/dice/DiceCanvas.tsx"],
    rules: {
      "no-restricted-imports": ["error", { patterns: WEB_PACKAGE_IMPORTS }],
    },
  },
  {
    // 테스트, 설정, 브라우저 테스트
    files: [
      "web/src/**/*.test.{ts,tsx}",
      "web/src/test/**/*.{ts,tsx}",
      "web/e2e/**/*.ts",
      "web/*.ts",
    ],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
      "no-console": "off",
      "no-restricted-globals": "off",
      "no-restricted-properties": "off",
      "react-hooks/rules-of-hooks": "off",
    },
  },
  {
    // 테스트는 그 기능의 폴더 밖을 볼 수 있다 (가짜를 넣으려고)
    files: ["web/src/**/*.test.{ts,tsx}", "web/src/test/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", { patterns: WEB_PACKAGE_IMPORTS }] },
  },
);
