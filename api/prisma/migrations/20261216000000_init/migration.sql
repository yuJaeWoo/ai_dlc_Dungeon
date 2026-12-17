-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "provider" TEXT NOT NULL,
    "providerUserId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "AuthSession" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL,
    CONSTRAINT "AuthSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Credential" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "ciphertext" TEXT NOT NULL,
    "last4" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Credential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Character" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "className" TEXT NOT NULL,
    "backgroundName" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "adventuresCompleted" INTEGER NOT NULL,
    "sheet" JSONB NOT NULL,
    "items" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ContentVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "scenarioId" TEXT NOT NULL,
    "scenarioTitle" TEXT NOT NULL,
    "ruleText" TEXT NOT NULL,
    "rulesData" JSONB NOT NULL,
    "scenario" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "characterId" TEXT NOT NULL,
    "contentVersionId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "endingId" TEXT,
    "characterName" TEXT NOT NULL,
    "scenarioTitle" TEXT NOT NULL,
    "endingTitle" TEXT,
    "turnCount" INTEGER NOT NULL,
    "lockToken" TEXT,
    "lockExpiresAt" DATETIME,
    "opening" TEXT NOT NULL,
    "state" JSONB NOT NULL,
    "revealedSceneIds" JSONB NOT NULL,
    "notes" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Turn" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "playerText" TEXT NOT NULL,
    "narrationHint" TEXT NOT NULL,
    "narration" TEXT,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL,
    "resolved" JSONB NOT NULL,
    "revealedSceneIds" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL,
    CONSTRAINT "Turn_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "User_provider_providerUserId_key" ON "User"("provider", "providerUserId");

-- CreateIndex
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");

-- CreateIndex
CREATE INDEX "Character_ownerId_createdAt_idx" ON "Character"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "Session_ownerId_updatedAt_idx" ON "Session"("ownerId", "updatedAt");

-- CreateIndex
CREATE INDEX "Session_characterId_idx" ON "Session"("characterId");

-- CreateIndex
CREATE UNIQUE INDEX "Turn_sessionId_seq_key" ON "Turn"("sessionId", "seq");


-- 캐릭터 하나에 진행 중인 세션은 하나다 (A-SESS-1). Prisma의 스키마로 쓸 수 없어 SQL로 둔다.
CREATE UNIQUE INDEX "Session_one_active_per_character" ON "Session"("characterId") WHERE "status" = 'active';
