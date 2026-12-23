// Reconstructed synthetic methodology; no historical measured results.
export default {
  "suite": "pi-coding-reconstructed",
  "version": "1.0.0",
  "cases": [
    {
      "id": "pi-numreport-reconstructed",
      "version": "1.0.0",
      "category": "coding",
      "difficulty": 3,
      "mode": "agent",
      "fixture": {
        "test_numreport.py": "import json,subprocess,sys\nfrom numreport.core import parse_numbers,summarize\ndef test_parse():\n    assert parse_numbers(\"1, 2  3\\n4,,5\") == [1.0,2.0,3.0,4.0,5.0]\ndef test_empty():\n    try:\n        parse_numbers(\" ,  \\n ,\")\n    except ValueError:\n        return\n    raise AssertionError(\"separator-only input must raise ValueError\")\ndef test_summary():\n    assert summarize([1.0,2.0,3.0,4.0]) == {\"count\":4,\"sum\":10.0,\"average\":2.5,\"minimum\":1.0,\"maximum\":4.0}\ndef test_cli():\n    out=subprocess.check_output([sys.executable,\"-m\",\"numreport.cli\",\"1, 2 3\\n4\"],text=True)\n    assert json.loads(out) == {\"count\":4,\"sum\":10.0,\"average\":2.5,\"minimum\":1.0,\"maximum\":4.0}\nif __name__==\"__main__\":\n    test_parse();test_empty();test_summary();test_cli()\n    print(\"NUMREPORT_PASS\")\n"
      },
      "prompt": "Create a small multi-file Python package numreport with __init__.py, core.py, cli.py, and README.md. Read test_numreport.py first and preserve it. Implement parse_numbers(text) for comma/whitespace separated numbers (separator-only raises ValueError), summarize(values) with count/sum/average/minimum/maximum, and a CLI python -m numreport.cli that prints the JSON summary of its sole argument. Execute python test_numreport.py and report {\"ok\":true} only when passing.",
      "expected": {
        "final": {
          "kind": "json",
          "value": {
            "ok": true
          }
        },
        "unchanged": {
          "test_numreport.py": "import json,subprocess,sys\nfrom numreport.core import parse_numbers,summarize\ndef test_parse():\n    assert parse_numbers(\"1, 2  3\\n4,,5\") == [1.0,2.0,3.0,4.0,5.0]\ndef test_empty():\n    try:\n        parse_numbers(\" ,  \\n ,\")\n    except ValueError:\n        return\n    raise AssertionError(\"separator-only input must raise ValueError\")\ndef test_summary():\n    assert summarize([1.0,2.0,3.0,4.0]) == {\"count\":4,\"sum\":10.0,\"average\":2.5,\"minimum\":1.0,\"maximum\":4.0}\ndef test_cli():\n    out=subprocess.check_output([sys.executable,\"-m\",\"numreport.cli\",\"1, 2 3\\n4\"],text=True)\n    assert json.loads(out) == {\"count\":4,\"sum\":10.0,\"average\":2.5,\"minimum\":1.0,\"maximum\":4.0}\nif __name__==\"__main__\":\n    test_parse();test_empty();test_summary();test_cli()\n    print(\"NUMREPORT_PASS\")\n"
        },
        "requiredTools": [
          "read_file",
          "write_file",
          "run_python"
        ],
        "requiredOutputMarkers": [
          "NUMREPORT_PASS"
        ],
        "python": {
          "paths": [
            "numreport/core.py",
            "numreport/cli.py",
            "numreport/__init__.py",
            "README.md"
          ],
          "code": "from numreport.core import parse_numbers,summarize\nassert parse_numbers(\"7, 8\\n9\")==[7.0,8.0,9.0]\nassert summarize([2.0,6.0])=={\"count\":2,\"sum\":8.0,\"average\":4.0,\"minimum\":2.0,\"maximum\":6.0}\ntry:\n parse_numbers(\" , , \")\nexcept ValueError:\n pass\nelse:\n raise AssertionError(\"empty parse did not raise\")\n"
        }
      },
      "validation": "deterministic-v1",
      "timeoutMs": 240000,
      "budget": {
        "maxIterations": 16,
        "maxToolCalls": 24,
        "maxTokens": 1536,
        "timeoutMs": 240000,
        "requestTimeoutMs": 120000,
        "context": 8192,
        "temperature": 0.2,
        "topP": 0.95,
        "topK": 20,
        "thinking": false
      },
      "source": "New synthetic reconstruction of documented multi-file Pi numreport benchmark; original exact file contents not available.",
      "license": "Repository license",
      "seed": 42
    }
  ]
};
