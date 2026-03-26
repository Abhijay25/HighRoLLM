CREATE TABLE `bot_memories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bot_id` text NOT NULL,
	`summary` text NOT NULL,
	`outcome` text NOT NULL,
	`game_type` text NOT NULL,
	`chips_won` real DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`bot_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `bot_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`backstory` text DEFAULT '' NOT NULL,
	`speech_style` text DEFAULT '' NOT NULL,
	`personality_badge` text DEFAULT 'neutral' NOT NULL,
	`trait_daring` real DEFAULT 0.5 NOT NULL,
	`trait_patience` real DEFAULT 0.5 NOT NULL,
	`trait_bluffing` real DEFAULT 0.5 NOT NULL,
	`trait_sociable` real DEFAULT 0.5 NOT NULL,
	`trait_superstitious` real DEFAULT 0.5 NOT NULL,
	`mood` text DEFAULT 'neutral' NOT NULL,
	`evolution_log` text DEFAULT '[]' NOT NULL,
	`catchphrases` text DEFAULT '[]' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `bot_stats` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bot_id` text NOT NULL,
	`game_type` text NOT NULL,
	`hands_played` integer DEFAULT 0 NOT NULL,
	`hands_won` integer DEFAULT 0 NOT NULL,
	`total_chips_won` real DEFAULT 0 NOT NULL,
	`total_chips_lost` real DEFAULT 0 NOT NULL,
	`biggest_win` real DEFAULT 0 NOT NULL,
	`biggest_loss` real DEFAULT 0 NOT NULL,
	FOREIGN KEY (`bot_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `game_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`table_id` text NOT NULL,
	`event_type` text NOT NULL,
	`player_id` text,
	`data` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`table_id`) REFERENCES `tables`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `players` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`is_bot` integer DEFAULT false NOT NULL,
	`cash` real DEFAULT 10000 NOT NULL,
	`chips` real DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`game_type` text NOT NULL,
	`min_bet` real DEFAULT 25 NOT NULL,
	`max_bet` real DEFAULT 500 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tables` (
	`id` text PRIMARY KEY NOT NULL,
	`room_id` text NOT NULL,
	`label` text NOT NULL,
	`max_seats` integer DEFAULT 6 NOT NULL,
	`min_players` integer DEFAULT 2 NOT NULL,
	`status` text DEFAULT 'waiting' NOT NULL,
	`seat_player_ids` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`room_id`) REFERENCES `rooms`(`id`) ON UPDATE no action ON DELETE no action
);
