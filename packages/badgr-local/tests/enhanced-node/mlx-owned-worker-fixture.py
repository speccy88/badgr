"""Cloud pure fixtures; imports worker source only, not MLX or any model."""
import contextlib, io, json, pathlib, runpy, types, unittest
M=runpy.run_path(str(pathlib.Path(__file__).resolve().parents[2]/'src/enhanced/mlx-owned-worker.py'))
class Fixtures(unittest.TestCase):
    def test_actual_worker_logic_fixture_packet(self):
        captured={}
        def stream(model,tok,prompt,max_tokens,sampler):
            captured['prompt']=prompt;captured['sampler']=sampler
            yield types.SimpleNamespace(text='x',prompt_tokens=len(prompt),generation_tokens=max_tokens,prompt_tps=111.5,generation_tps=22.25,peak_memory=.91,finish_reason='length')
        mx=types.SimpleNamespace(random=types.SimpleNamespace(seed=lambda s:captured.update(seed=s)))
        sample=lambda **kwargs:kwargs
        f=io.StringIO()
        with contextlib.redirect_stdout(f):M['run']((mx,stream,sample),{'id':'fixture','op':'benchmark','seed':42,'maxTokens':8,'promptTokens':16,'temperature':0.2,'topP':.95,'topK':40,'minP':.01},None,None,{'vocabSize':64},64)
        d=json.loads(f.getvalue());self.assertEqual(d['promptTokens'],16);self.assertEqual(d['outputTokens'],8);self.assertEqual(d['generationTokensPerSecond'],22.25);self.assertTrue(d['matchedTokenLengths']);self.assertEqual(captured['seed'],42);self.assertEqual(captured['sampler'],{'temp':.2,'top_p':.95,'top_k':40,'min_p':.01});self.assertEqual(len(captured['prompt']),16)
    def test_worker_refuses_unsupported_fields_before_generation(self):
        with self.assertRaises(ValueError):M['run']((None,None,None),{'id':'x','op':'generate','tools':[]},None,None,{},64)
    def test_api_signature_refusal(self):
        def load(*,return_config,tokenizer_config):pass
        def stream(model,tok,prompt,max_tokens,**kwargs):pass
        def step(*,sampler):pass
        def sampler(temp,top_p,top_k,min_p):pass
        self.assertIn('return_config',M['check_api'](load,stream,step,sampler))
        with self.assertRaises(ValueError):M['check_api'](load,stream,step,lambda temp:None)
if __name__=='__main__':unittest.main()
