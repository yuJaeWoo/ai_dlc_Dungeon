import { Global, Module } from "@nestjs/common";

import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";
import { CLOCK, systemClock } from "./clock.js";
import { cryptoDiceFactory, DICE_FACTORY } from "./dice.js";
import { cryptoIds, ID_GENERATOR } from "./ids.js";
import { APP_LOGGER, createLogger } from "./logger.js";

@Global()
@Module({
  providers: [
    { provide: CLOCK, useValue: systemClock },
    { provide: ID_GENERATOR, useValue: cryptoIds },
    { provide: DICE_FACTORY, useValue: cryptoDiceFactory },
    {
      provide: APP_LOGGER,
      useFactory: (config: AppConfig) => createLogger(config),
      inject: [APP_CONFIG],
    },
  ],
  exports: [CLOCK, ID_GENERATOR, DICE_FACTORY, APP_LOGGER],
})
export class CommonModule {}
