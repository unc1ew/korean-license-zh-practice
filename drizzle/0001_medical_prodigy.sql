CREATE INDEX `rate_expiry_idx` ON `auth_rate_limits` (`expires_at`);--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `learning_sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_expiry_idx` ON `learning_sessions` (`expires_at`);