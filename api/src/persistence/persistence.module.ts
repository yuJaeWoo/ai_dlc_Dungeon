import { Global, Module } from "@nestjs/common";

import { AuthSessionRepository } from "./auth-session.repository.js";
import { CharacterRepository } from "./character.repository.js";
import { ContentVersionRepository } from "./content-version.repository.js";
import { CredentialRepository } from "./credential.repository.js";
import { PrismaService } from "./prisma.service.js";
import { SessionRepository } from "./session.repository.js";
import { UserRepository } from "./user.repository.js";

const REPOSITORIES = [
  UserRepository,
  AuthSessionRepository,
  CredentialRepository,
  CharacterRepository,
  ContentVersionRepository,
  SessionRepository,
];

@Global()
@Module({
  providers: [PrismaService, ...REPOSITORIES],
  exports: [PrismaService, ...REPOSITORIES],
})
export class PersistenceModule {}
