import { Module } from "@nestjs/common";

import { CredentialModule } from "../credential/credential.module.js";
import { GmModule } from "../gm/gm.module.js";
import { SessionController } from "./session.controller.js";
import { SessionService } from "./session.service.js";
import { TurnService } from "./turn.service.js";

@Module({
  imports: [GmModule, CredentialModule],
  controllers: [SessionController],
  providers: [SessionService, TurnService],
})
export class SessionModule {}
