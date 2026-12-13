# New credential proposals

Use a trusted local process that already has the new value, with the user's permission to save it. Serialize a single UTF-8 JSON object in memory. Send it to the matched CLI's `propose` subcommand over standard input. Do not paste the secret into a terminal, a prompt, a file, or a command argument.

Example for a Python process already holding the new development key in its environment, after verifying the executable and confirming the intended labels:

```python
import json
import os
import subprocess

request = {
    "Provider": "deepseek", "Kind": "api", "Env": "dev",
    "Project": "Example", "Label": "Development",
    "Fields": [{"Name": "API_KEY", "Value": os.environ["DEEPSEEK_API_KEY"]}],
}
result = subprocess.run(
    ["vault-agent", "propose"],
    input=json.dumps(request).encode("utf-8"),
    check=True, stdout=subprocess.PIPE,
)
receipt = json.loads(result.stdout)
print(receipt["status"], receipt["id"][:16])
```

Use the provider's exact catalog ID or `custom`. Env is dev, test, staging or prod. Kind determines the required Fields in order.

| Kind | Fields |
| --- | --- |
| api | API_KEY |
| token | TOKEN |
| pair | ACCESS_KEY_ID, SECRET_ACCESS_KEY |
| oauth | CLIENT_ID, CLIENT_SECRET |
| login | USERNAME, PASSWORD |
| pem | CERTIFICATE, PRIVATE_KEY |

A pending receipt means the user must verify the request ID prefix, project, provider, environment and fields in Agent inbox. Do not approve it for them or claim it has already been saved. If delivery is uncertain, check the inbox before proposing again.
