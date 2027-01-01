"""Exercise the factory's prompt boundary with a local in-memory model stub."""
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
from server import Workshop, Project, dump


class IndependentReview(unittest.TestCase):
    def test_review_gets_previous_answer_instead_of_draft_notes(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, {
                'MANGO36_HOME': str(Path(tmp) / 'home'), 'MANGO_DEVICE_ONLY': '1'}):
            root = Path(tmp).resolve() / 'test'
            root.mkdir()
            app = Workshop(Project(root))
            try:
                state = app.dispatch(app.key, 'hub', dump({'op': 'init'}))
                ctx = {k: state[k] for k in ('user', 'epoch')}
                model = root / 'test.gguf'
                model.write_bytes(b'input-boundary-test')
                app.models = [model]
                prompts = []

                def route(path, prompt, *args, **kwargs):
                    prompts.append(prompt)
                    return dict(backend='stub', body='specification-block' if len(prompts)==1 else 'review')

                team = dict(name='Проверка', agents=[
                    dict(role='Автор', model=model.name, instruction='draft-only-instruction'),
                    dict(role='Рецензент', model=model.name, instruction='review-only-instruction',
                         previous=True)])
                request = dict(op='factoryRun', query='public-objective', body='draft-only-notes',
                               team=team, keep=False, **ctx)
                with patch.object(app.gpu, 'route', side_effect=route):
                    app.dispatch(app.key, 'hub', dump(request))
                    worker = app.hub37.worker
                    if worker:
                        worker.join(10)
                self.assertEqual(app.hub37.jobs[0]['status'], 'готово')
                self.assertEqual(len(prompts), 2)
                self.assertIn('draft-only-notes', prompts[0])
                self.assertIn('public-objective', prompts[1])
                self.assertIn('specification-block', prompts[1])
                self.assertIn('review-only-instruction', prompts[1])
                self.assertNotIn('draft-only', prompts[1])
            finally:
                app.sync.stop(True)


if __name__ == '__main__':
    unittest.main()
