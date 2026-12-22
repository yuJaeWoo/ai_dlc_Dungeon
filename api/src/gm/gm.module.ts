import { Module } from "@nestjs/common";

import { Adjudicator } from "./adjudicator.js";
import { Narrator } from "./narrator.js";

@Module({ providers: [Adjudicator, Narrator], exports: [Adjudicator, Narrator] })
export class GmModule {}
