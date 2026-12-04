"""Execute scope decisions against complete immutable synthetic Git trees."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from scripts.verification_plan import plan

ROOT = Path(__file__).resolve().parents[1]

class VerificationPlanTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.git('init', '-q')
        self.git('config', 'user.name', 'Synthetic Example')
        self.git('config', 'user.email', 'bot@noreply.github.com')
        for name, text in {'README.md':'old', 'docs/guide.md':'old', 'assets/app.js':'trusted runtime',
                           'docs/DATA-BOUNDARY.md':'protected', 'updates/manifest.json':json.dumps({'stable':{'version':'0.10.17'},'beta':{}})}.items():
            self.write(name, text)
        self.base = self.commit()

    def tearDown(self): self.tmp.cleanup()
    def git(self,*args):
        return subprocess.check_output(['git','-C',str(self.root),*args],stderr=subprocess.DEVNULL).decode().strip()
    def write(self,name,text):
        p=self.root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(text)
    def commit(self):
        self.git('add','.');self.git('commit','-qm','Synthetic scope fixture');return self.git('rev-parse','HEAD')
    def scope(self): return plan(self.root,self.base,self.commit())['scope']

    def test_ordinary_documents_do_not_require_unrelated_runtime_or_browser_tests(self):
        self.write('docs/guide.md','new');self.assertEqual(self.scope(),'documentation')
    def test_readme_and_changelog_are_documentation(self):
        self.write('README.md','new');self.write('CHANGELOG.md','new');self.assertEqual(self.scope(),'documentation')
    def test_runtime_tests_policy_unknown_and_previous_names_cannot_select_fast_path(self):
        for name in ['assets/app.js','tests/new.test.cjs','.github/workflows/new.yml','scripts/verification_plan.py','docs/DATA-BOUNDARY.md','unknown.txt']:
            with self.subTest(name=name):
                self.git('reset','--hard',self.base);self.git('clean','-fd');self.write(name,'new')
                self.assertEqual(self.scope(),'full')
        self.git('reset','--hard',self.base);self.git('clean','-fd')
        self.git('mv','docs/DATA-BOUNDARY.md','docs/ordinary.md')
        self.assertEqual(self.scope(),'full')
    def test_symlink_executable_mode_and_submodule_fail_closed(self):
        self.write('docs/run.md','new');os.chmod(self.root/'docs/run.md',0o755)
        self.assertEqual(self.scope(),'full')
        self.git('reset','--hard',self.base);self.git('clean','-fd')
        (self.root/'docs/link.md').symlink_to('../assets/app.js');self.assertEqual(self.scope(),'full')
        self.git('reset','--hard',self.base);self.git('clean','-fd')
        self.git('update-index','--add','--cacheinfo','160000,'+self.base+',docs/module.md')
        self.git('commit','-qm','Synthetic gitlink')
        self.assertEqual(plan(self.root,self.base,self.git('rev-parse','HEAD'))['scope'],'full')
    def test_beta_metadata_retains_installation_and_contract_checks(self):
        self.write('updates/manifest.json',json.dumps({'stable':{'version':'0.10.17'},'beta':{'version':'new'}}))
        self.write('updates/packages/moondog-0.10.18-beta.404.json','synthetic envelope; validation is a separate blocking gate')
        self.assertEqual(self.scope(),'package-metadata')
    def test_stable_change_malformed_manifest_and_package_only_remain_full(self):
        for text in ['{}','invalid',json.dumps({'stable':{'version':'different'},'beta':{}})]:
            self.git('reset','--hard',self.base);self.write('updates/manifest.json',text)
            self.assertEqual(self.scope(),'full')
        self.git('reset','--hard',self.base)
        self.write('updates/packages/moondog-0.10.18-beta.404.json','unknown');self.assertEqual(self.scope(),'full')
    def test_empty_invalid_unavailable_or_unrelated_revisions_remain_full(self):
        for base,head in [(self.base,self.base),('bad',self.base),('a'*40,self.base)]:
            self.assertEqual(plan(self.root,base,head)['scope'],'full')
        self.git('checkout','--orphan','unrelated');self.git('rm','-rf','.')
        self.write('README.md','new');head=self.commit()
        self.assertEqual(plan(self.root,self.base,head)['scope'],'full')
    def test_working_tree_claims_cannot_hide_changed_runtime(self):
        self.write('assets/app.js','changed runtime');head=self.commit()
        self.write('assets/app.js','trusted runtime');self.write('.verification-plan.json','{"scope":"documentation"}')
        self.assertEqual(plan(self.root,self.base,head)['scope'],'full')

    def test_real_workflow_shell_ignores_candidate_classifier_and_fails_full_on_parent_mismatch(self):
        trusted=(ROOT/'scripts/verification_plan.py').read_text()
        self.write('scripts/verification_plan.py',trusted);self.base=self.commit()
        shell=(ROOT/'.github/workflows/clean-install-proof.yml').read_text().split('      - name: Classify exact pull request change scope',1)[1].split('      - name:',1)[0]
        shell=shell.split('        run: |\n',1)[1]
        shell='\n'.join(line[10:]for line in shell.splitlines())
        def execute(head,expected_head=None):
            tree=self.git('rev-parse',head+'^{tree}')
            merge=self.git('commit-tree',tree,'-p',self.base,'-p',head,'-m','Synthetic GitHub merge')
            with tempfile.TemporaryDirectory()as td:
                output=Path(td)/'outputs'
                env={**os.environ,'GITHUB_EVENT_NAME':'pull_request','GITHUB_SHA':merge,
                     'PR_BASE_SHA':self.base,'PR_HEAD_SHA':expected_head or head,
                     'RUNNER_TEMP':td,'GITHUB_OUTPUT':str(output)}
                run=subprocess.run(['bash','-c',shell],cwd=self.root,env=env,capture_output=True)
                return run.returncode,output.read_text()if output.exists()else ''
        self.write('docs/guide.md','new');head=self.commit()
        self.assertEqual(execute(head),(0,'scope=documentation\n'))
        self.write('assets/app.js','changed runtime')
        self.write('scripts/verification_plan.py',"raise SystemExit('candidate helper must never execute')")
        head=self.commit()
        self.assertEqual(execute(head),(0,'scope=full\n'))
        self.assertEqual(execute(head,self.base),(0,'scope=full\n'))


    def test_clean_install_checkout_retains_the_ancestry_required_for_document_scope(self):
        # Reproduce GitHub's PR merge checkout: depth two contains both parent
        # objects, but marks them shallow and hides the head -> base edge.
        self.write('docs/guide.md','new');head=self.commit()
        tree=self.git('rev-parse',head+'^{tree}')
        merge=self.git('commit-tree',tree,'-p',self.base,'-p',head,'-m','Synthetic PR merge')
        self.git('update-ref','refs/heads/ci-merge',merge)
        with tempfile.TemporaryDirectory()as td:
            checkout=Path(td)
            def git(*args):
                return subprocess.check_output(['git','-C',str(checkout),*args],stderr=subprocess.DEVNULL).decode().strip()
            git('init','-q');git('fetch','--depth=2',self.root.as_uri(),merge)
            self.assertEqual(plan(checkout,self.base,head)['scope'],'full',
                             'Missing ancestry must safely retain full verification')
            git('fetch','--unshallow',self.root.as_uri(),merge)
            self.assertEqual(plan(checkout,self.base,head)['scope'],'documentation')
        import re
        workflow=(ROOT/'.github/workflows/clean-install-proof.yml').read_text()
        depth=re.search(r'fetch-depth:\s*(\d+)',workflow)
        self.assertIsNotNone(depth)
        self.assertEqual(depth.group(1),'0','A shallow checkout defeats the trusted scope fast path')


class VerificationWorkflowTests(unittest.TestCase):
    def test_pr_merge_ref_advanced_after_event_falls_back_to_full_verification(self):
        with tempfile.TemporaryDirectory() as td:
            repo=Path(td)
            def git(*args):
                return subprocess.check_output(['git','-C',str(repo),*args],stderr=subprocess.DEVNULL).decode().strip()
            git('init','-q')
            git('config','user.name','Synthetic Example')
            git('config','user.email','bot@noreply.github.com')
            (repo/'README.md').write_text('event base')
            (repo/'assets').mkdir();(repo/'assets/app.js').write_text('trusted runtime')
            (repo/'scripts').mkdir()
            (repo/'scripts/verification_plan.py').write_text("raise SystemExit('scope classifier must not run after parent mismatch')\n")
            git('add','.');git('commit','-qm','Synthetic event base');base=git('rev-parse','HEAD')
            git('switch','-qc','candidate')
            (repo/'assets/app.js').write_text('candidate runtime')
            git('add','.');git('commit','-qm','Synthetic candidate');head=git('rev-parse','HEAD')
            git('switch','-qc','advanced-base',base)
            (repo/'README.md').write_text('advanced live base')
            git('add','.');git('commit','-qm','Synthetic advanced base');advanced=git('rev-parse','HEAD')
            git('merge','--no-edit','candidate')
            merge=git('rev-parse','HEAD')
            self.assertEqual(git('rev-parse',merge+'^1'),advanced)
            self.assertEqual(git('rev-parse',merge+'^2'),head)

            workflow=(ROOT/'.github/workflows/clean-install-proof.yml').read_text()
            import re
            match=re.search(r'      - name: Classify exact pull request change scope\n.*?        run: \|\n(.*?)(?=      - name: Run full functional and policy regressions)',workflow,re.S)
            self.assertIsNotNone(match)
            shell='\n'.join(line[10:] if line.startswith('          ') else line for line in match.group(1).splitlines())
            runner=repo/'runner-temp';runner.mkdir()
            output=repo/'github-output'
            env={**os.environ,'GITHUB_EVENT_NAME':'pull_request','GITHUB_SHA':merge,
                 'PR_BASE_SHA':base,'PR_HEAD_SHA':head,'RUNNER_TEMP':str(runner),'GITHUB_OUTPUT':str(output)}
            result=subprocess.run(['bash','-c',shell],cwd=repo,env=env,capture_output=True,text=True)
            self.assertEqual(result.returncode,0,result.stderr)
            self.assertIn('scope=full',output.read_text())
            proof=json.loads((repo/'verification-plan.json').read_text())
            self.assertEqual(proof['scope'],'full')
            self.assertIn('merge',proof['reason'].lower())

    def test_both_workflows_execute_only_base_classifier_with_bootstrap_full_fallback(self):
        for name in ['clean-install-proof']:
            text=(ROOT/'.github/workflows'/f'{name}.yml').read_text()
            self.assertIn('git show "$base:scripts/verification_plan.py" > "$helper"',text)
            self.assertIn('echo \'scope=full\' >> "$GITHUB_OUTPUT"',text)
            self.assertIn('if [[ "$merge_base" != "$base" || "$merge_head" != "$head" ]]; then',text)
            self.assertIn('retaining full verification.',text)
            self.assertLess(text.index('if [[ "$merge_base"'),text.index('python3 "$helper"'))
            self.assertNotIn('python3 scripts/verification_plan.py',text)
    def test_publication_aggregator_rejects_failures_cancelled_skipped_missing_unknown(self):
        text=(ROOT/'.github/workflows/publication-check.yml').read_text()
        block=text.split('      - name: Require every privacy result',1)[1]
        code=block.split("          python3 - <<'PY'\n",1)[1].split('\n          PY',1)[0]
        code='\n'.join(line[10:] for line in code.splitlines())
        import sys
        expected=['public-boundary','history-boundary','history-strict']
        def run(results):
            env={**os.environ,'RESULTS':json.dumps(results)}
            return subprocess.run([sys.executable,'-c',code],env=env,capture_output=True).returncode
        self.assertEqual(run({k:{'result':'success'}for k in expected}),0)
        for result in ['failure','cancelled','skipped','unknown',None]:
            for key in expected:
                values={k:{'result':'success'}for k in expected};values[key]={'result':result}
                self.assertNotEqual(run(values),0)
        self.assertNotEqual(run({}),0)
        self.assertIn('needs: [public-boundary, history-boundary, history-strict]',text)
        self.assertIn('if: always()',text)
    def test_full_functional_suites_are_required_by_clean_install_proof(self):
        text=(ROOT/'.github/workflows/clean-install-proof.yml').read_text()
        block=text.split('      - name: Run full functional and policy regressions',1)[1].split('      - name:',1)[0]
        self.assertIn("if: steps.scope.outputs.scope == 'full'",block)
        self.assertEqual(block.count('node --test --test-concurrency=2 tests/*.test.cjs'),1)
        self.assertEqual(block.count("python3 -m unittest discover -s tests -p 'test_*.py'"),1)
        self.assertNotIn('continue-on-error',block)
    def test_no_security_scan_is_skipped_or_cached_by_scope(self):
        text=(ROOT/'.github/workflows/publication-check.yml').read_text()
        for job,script in [('history-boundary','audit_git_history.py'),('history-strict','audit_public_git_history.py')]:
            block=text.split('  '+job+':',1)[1]
            self.assertIn('TRUSTED_SCRIPT: '+script,block)
            self.assertIn('source = (trusted / name).read_bytes()',block)
            self.assertIn('exec(compile(source, filename',block)
        clean=(ROOT/'.github/workflows/clean-install-proof.yml').read_text()
        self.assertIn("key: distribution-vendor-v1-${{ runner.os }}-${{ hashFiles('distribution/dependencies.json', 'scripts/prepare_distribution_vendor.sh') }}",clean)
        self.assertLess(clean.index('python3 scripts/verify_distribution_vendor.py'),clean.index('python3 scripts/build_distribution.py --vendor-dir'))

if __name__=='__main__':unittest.main()
