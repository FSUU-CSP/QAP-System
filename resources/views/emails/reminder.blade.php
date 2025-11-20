<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>Reminder</title>
	<!-- Inline, table-based styles for broad email client support (incl. Gmail) -->
	<style>
		/* Clients ignore embedded CSS frequently; keep critical styles inline below as well */
		@media (prefers-color-scheme: dark) {
			.wrapper { background-color: #121212 !important; }
			.card { background-color: #1e1e1e !important; color: #e6e6e6 !important; }
			.text-muted { color: #b5b5b5 !important; }
			hr { border-color: #333 !important; }
		}
	</style>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;">
	<table class="wrapper" role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f3f4f6;padding:24px 0;">
		<tr>
			<td align="center">
				<table role="presentation" cellpadding="0" cellspacing="0" width="600" style="width:600px;max-width:600px;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;" class="card">
					<tr>
						<td style="background:#0d47a1;height:6px;line-height:6px;font-size:0;">&nbsp;</td>
					</tr>
					<tr>
						<td style="padding:16px 20px;">
							<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
								<tr>
									<td align="left" style="font:700 16px Arial, Helvetica, sans-serif;color:#111827;">
										{{ config('app.name', 'Document Management System') }}
									</td>
									<td align="right" style="font:400 12px Arial, Helvetica, sans-serif;color:#6b7280;">
										{{ now()->format('M d, Y') }}
									</td>
								</tr>
							</table>
						</td>
					</tr>
					<tr>
						<td style="padding:0 20px;">
							<h1 style="margin:0 0 8px 0;font:700 20px Arial, Helvetica, sans-serif;color:#111827;">
								Reminder: {{ $subject ?? 'Notification' }}
							</h1>
							<p style="margin:0 0 16px 0;font:400 14px/1.6 Arial, Helvetica, sans-serif;color:#374151;">
								Hello {{ $user?->firstName ?? 'User' }},
							</p>
							@if(!empty($scheduledAt))
								<p style="margin:0 0 8px 0;font:400 13px Arial, Helvetica, sans-serif;color:#374151;">
									<strong>Scheduled Time:</strong> {{ $scheduledAt }}
								</p>
							@endif
							@if(!empty($documentName))
								<p style="margin:0 0 8px 0;font:400 13px Arial, Helvetica, sans-serif;color:#374151;">
									<strong>Document:</strong> {{ $documentName }}
								</p>
							@endif
							<hr style="border:none;border-top:1px solid #e5e7eb;margin:12px 0;">
							<div style="font:400 14px/1.7 Arial, Helvetica, sans-serif;color:#111827;">
								{!! nl2br(e($message ?? '')) !!}
							</div>
							<hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0;">
							<p style="margin:0 0 4px 0;font:400 12px Arial, Helvetica, sans-serif;color:#6b7280;" class="text-muted">
								If you believe you received this in error, you can safely ignore it.
							</p>
							<p style="margin:0 0 20px 0;font:400 12px Arial, Helvetica, sans-serif;color:#6b7280;" class="text-muted">
								Sent by {{ config('app.name', 'Document Management System') }}.
							</p>
						</td>
					</tr>
				</table>
			</td>
		</tr>
	</table>
</body>
</html>


