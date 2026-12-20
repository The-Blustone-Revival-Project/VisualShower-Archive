# SPDX-License-Identifier: GPL-3.0-only
"""Replace the two exact addresses on the dedicated archive WAF policy."""
import argparse
import ipaddress
import re
import time


def addresses(v4, v6):
    result = []
    for value, family in [(v4, 4), (v6, 6)]:
        ip = ipaddress.ip_address(value)
        if ip.version != family or not ip.is_global or ip.is_multicast or "%" in value:
            raise ValueError("Expected one global unicast address per family")
        result.append(f"{ip}/{32 if family == 4 else 128}")
    return result


def condition(policy):
    props = policy["properties"]
    settings = props["policySettings"]
    rule, = props["customRules"]["rules"]
    match, = rule["matchConditions"]
    if not (settings["mode"] == "Prevention" and settings["enabledState"] == "Enabled"
            and rule["name"] == "RestrictSocket" and rule["action"] == "Block"
            and rule["enabledState"] == "Enabled" and match["matchVariable"] == "SocketAddr"
            and match["operator"] == "IPMatch" and match["negateCondition"] is True):
        raise ValueError("Unexpected policy configuration")
    networks = [ipaddress.ip_network(x) for x in match["matchValue"]]
    if sorted((ip.version, ip.prefixlen) for ip in networks) != [(4, 32), (6, 128)]:
        raise ValueError("Expected exactly two host entries")
    return match


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ("subscription", "group", "policy", "ipv4", "ipv6"):
        parser.add_argument("--" + field, required=True)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    wanted = addresses(args.ipv4, args.ipv6)
    if not all(re.fullmatch(r"[a-zA-Z0-9_.()-]+", x)
               for x in [args.subscription, args.group, args.policy]):
        parser.error("Use a subscription ID and simple Azure resource names")
    import requests
    from azure.identity import AzureCliCredential
    url = (f"https://management.azure.com/subscriptions/{args.subscription}"
           f"/resourceGroups/{args.group}/providers/Microsoft.Network/"
           f"FrontDoorWebApplicationFirewallPolicies/{args.policy}?api-version=2025-03-01")
    credential = AzureCliCredential(subscription=args.subscription)
    token = credential.get_token("https://management.azure.com/.default").token
    headers = {"Authorization": "Bearer " + token}

    def get():
        response = requests.get(url, headers=headers, timeout=60)
        response.raise_for_status()
        return response.json()

    policy = get()
    props = policy["properties"]
    match = condition(policy)
    if set(match["matchValue"]) == set(wanted):
        print("Both addresses already match.")
        return
    if not args.apply:
        print("Address change pending. Re-run with --apply to replace both entries.")
        return
    if props["provisioningState"] != "Succeeded":
        raise RuntimeError("Policy update already pending or failed")
    match["matchValue"] = wanted
    body = {k: policy[k] for k in ("location", "sku", "tags") if k in policy}
    body["properties"] = {k: props[k] for k in ("policySettings", "customRules", "managedRules")}
    requests.put(url, headers=headers, json=body, timeout=90).raise_for_status()
    for _ in range(40):
        time.sleep(5)
        current = get()
        if (current["properties"]["provisioningState"] == "Succeeded"
                and set(condition(current)["matchValue"]) == set(wanted)):
            print("Policy updated. Verify both networks after edge propagation.")
            return
    raise RuntimeError("Update not confirmed. Check Azure before retrying.")


if __name__ == "__main__":
    main()
