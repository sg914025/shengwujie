"""张轩博 · 用项目 Python 独立运行，避免在 Django 主进程加载视觉运行库。"""
import sys
import tempfile
import shutil
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from reconstruct import ROOT,decode,load,track,loop_delta,np,cv2
from visual_walk import find_loops,transitions,read_motion,stair_geometry,forward

class WalkTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp=tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        path=Path(cls.tmp.name)
        shutil.copyfile(ROOT/'assets'/'room-tour.mp4',path/'source.video')
        cls.files=decode(path)
        cls.motion=read_motion(cls.files,load,track,lambda *args:None)
        cls.loops=find_loops(cls.files,cls.motion,load,loop_delta)

    def test_apartment(self):
        self.assertEqual(len(self.loops),3)
        self.assertTrue(all(end>start for start,end in self.loops))
        self.assertTrue(all(a[1]<b[0] for a,b in zip(self.loops,self.loops[1:])))
        events=transitions(self.files,self.motion,self.loops,load,lambda im:im.shape)
        self.assertEqual([ev['kind'] for ev in events],['up','down'])
        self.assertTrue(self.loops[1][1]<events[0]['at']*6<self.loops[2][0])
        self.assertGreater(events[1]['at']*6,self.loops[2][1])

    def test_static_stairs_do_not_change_floor(self):
        candidates=[p for p in self.files[::6] if stair_geometry(cv2.cvtColor(load(p),cv2.COLOR_BGR2GRAY))]
        self.assertTrue(candidates)
        self.assertEqual(transitions([candidates[0]]*30,np.zeros((29,2)),[],load,lambda im:None),[])

    def test_partial_turn(self):
        a,b=self.loops[0]
        end=(a+b)//2
        self.assertEqual(find_loops(self.files[a:end+1],self.motion[a:end],load,loop_delta),[])

    def test_empty_wall(self):
        img=np.full((300,510),165,np.uint8)
        self.assertIsNone(stair_geometry(img))
        self.assertEqual(forward(img,img),0.)

if __name__=='__main__':
    unittest.main()
