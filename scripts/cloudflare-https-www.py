#!/usr/bin/env python3
"""ditchfest.su in Cloudflare: Always Use HTTPS, www CNAME, www -> apex 301.

Run by Max (agents may not write to Cloudflare). Idempotent: a second run
changes nothing. Token: ~/.config/ditchfest/cloudflare_token, scoped to the
ditchfest.su zone with Zone Settings:Edit, DNS:Edit, Single Redirect:Edit
(called "Dynamic Redirect" in older dashboards). Other redirect rules in the
zone are kept; only the one with RULE_DESC is (re)written.

    python3 scripts/cloudflare-https-www.py
"""
import json
import os
import sys
import urllib.error
import urllib.request

ZONE = 'ditchfest.su'
TOKEN_FILE = os.path.expanduser('~/.config/ditchfest/cloudflare_token')
API = 'https://api.cloudflare.com/client/v4'
RULE_DESC = 'www -> apex (ditchfest)'
PHASE = 'http_request_dynamic_redirect'

with open(TOKEN_FILE) as f:
    TOKEN = f.read().strip()


def call(method, path, body=None, ok404=False):
    req = urllib.request.Request(
        API + path,
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={'Authorization': f'Bearer {TOKEN}', 'Content-Type': 'application/json'},
    )
    try:
        with urllib.request.urlopen(req) as r:
            return json.load(r)['result']
    except urllib.error.HTTPError as e:
        if ok404 and e.code == 404:
            return None
        sys.exit(f'{method} {path} -> HTTP {e.code}: {e.read().decode()[:400]}')


zones = call('GET', f'/zones?name={ZONE}')
if not zones:
    sys.exit(f'zone {ZONE} not visible to this token')
zid = zones[0]['id']

# 1. Always Use HTTPS (edge redirect; origin stays HTTP under Flexible, no loop)
cur = call('GET', f'/zones/{zid}/settings/always_use_https')
if cur['value'] != 'on':
    call('PATCH', f'/zones/{zid}/settings/always_use_https', {'value': 'on'})
    print('always_use_https: on')
else:
    print('always_use_https: already on')

# 2. www CNAME, proxied
recs = call('GET', f'/zones/{zid}/dns_records?name=www.{ZONE}')
if recs:
    print(f'www record exists: {recs[0]["type"]} -> {recs[0]["content"]} proxied={recs[0]["proxied"]}')
else:
    call('POST', f'/zones/{zid}/dns_records',
         {'type': 'CNAME', 'name': 'www', 'content': ZONE, 'proxied': True, 'ttl': 1})
    print('www CNAME created (proxied)')

# 3. Redirect rule www -> https://ditchfest.su/<path>?<query>, 301
rule = {
    'description': RULE_DESC,
    'expression': f'(http.host eq "www.{ZONE}")',
    'action': 'redirect',
    'action_parameters': {'from_value': {
        'status_code': 301,
        'target_url': {'expression': f'concat("https://{ZONE}", http.request.uri.path)'},
        'preserve_query_string': True,
    }},
    'enabled': True,
}
entry = call('GET', f'/zones/{zid}/rulesets/phases/{PHASE}/entrypoint', ok404=True)
keep = [
    {k: r[k] for k in ('description', 'expression', 'action', 'action_parameters', 'enabled') if k in r}
    for r in (entry or {}).get('rules', [])
    if r.get('description') != RULE_DESC
]
call('PUT', f'/zones/{zid}/rulesets/phases/{PHASE}/entrypoint', {'rules': keep + [rule]})
print(f'redirect rule set ({len(keep)} other rule(s) kept)')
print('check in a minute: curl -sI http://ditchfest.su ; curl -sI https://www.ditchfest.su')
