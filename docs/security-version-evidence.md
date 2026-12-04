# User-management authorization version evidence

The version range below comes from the 24 artifacts listed by the public npm registry for `create-stackforge-app` during the audit. Each tarball’s generated users controller, JWT guard and strategy, users service, module registration, and generator wiring were inspected. The live reproduction was performed separately.

| Published versions inspected | Observed source behavior | Affected generated apps |
| --- | --- | --- |
| `1.0.0`, `1.0.1`, `1.0.2`, `1.0.3`, `1.0.4`, `1.0.5`, `1.0.6`, `1.0.7`, `1.0.8`, `1.0.9`, `1.0.10`, `1.1.0`, `1.1.1` | The three generated create, list and read methods use JWT authentication without a management role or ownership check. List and single-account responses include email. PATCH and DELETE are absent from the inspected controller. | The default generated backend wires in `UsersModule`. The later Dashboard, API-only and Minimal preset distinctions do not apply to this group. |
| `1.2.0` | The same problem extends to generated update and delete methods. The service accepts a replacement password on user update. | The default generated backend wires in `UsersModule`. |
| `1.3.0`, `1.3.1`, `1.4.0`, `1.4.1`, `1.4.2`, `1.5.0`, `1.5.1`, `1.5.2`, `1.5.3`, `1.6.0` | The five management methods use JWT authentication without an independent management authorization check. Update accepts password replacement. | Dashboard and API-only include the management module. Stock Minimal omits it. |

**Earliest verified by source inspection:** v1.0.0 for broad create, list and read access, and v1.2.0 for cross-account password replacement and deletion. **Latest verified:** v1.6.0.

The live HTTP reproduction used a genuine published v1.6.0 Dashboard scaffold and an ordinary authenticated session. Cross-account management, password replacement, and deletion were reproduced. The v1.6.0 API-only result is based on its published generator selecting the same users controller. No earlier version was run through a live HTTP reproduction during this investigation.

This is evidence about stock published package artifacts. The authorization behavior of customized deployments, unpublished builds, and artifacts outside the inspected npm list is unknown. See the [existing-project remediation guide](security-remediation.md).
