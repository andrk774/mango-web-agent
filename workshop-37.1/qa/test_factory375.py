"""Offline text-only agents for the workshop. No installed model or running service is needed."""
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
import factory37


def role(skill, body):
    return factory37.local({'skill':'solid_' + skill}, '', body)


class SolidTeam(unittest.TestCase):
    def test_routing_and_dimensions(self):
        request = 'Фланец Ø90, толщина 8, центр 30, 6 отверстий Ø6 на окружности 66'
        design = role('design', request)
        engineer = role('engineer', design)
        review = role('check', engineer)
        for result in (design, engineer, review):
            self.assertEqual(result.splitlines()[0], 'Деталь · ' + request)
        self.assertIn('Отверстий · 6', design)
        self.assertIn('Обод 30 мм', engineer)
        self.assertIn('осями отверстий 33 мм', engineer)
        self.assertIn('Проверены только числа', review)
        self.assertIn('не найдено', review)

    def test_walls_and_units(self):
        self.assertIn('76 × 36 × 28 мм',role('engineer','Корпус 8×4×3 см, стенка 2'))
        self.assertIn('Стенка тоньше',role('check','Корпус 40×20×10, стенка 0,8.'))
        self.assertIn('перекрывают',role('check','Стакан Ø50, высота 40, стенка 26'))
        self.assertIn('Проход должен',role('check','Кольцо 30×40×10'))
        self.assertIn('ориентацию',role('check','Брусок 90×300×50'))
        self.assertIn('положительными',role('check','Цилиндр Ø20, высота -10'))

    def test_pitch_profiles_and_clearance(self):
        self.assertIn('около 16', role('engineer', 'Болт М8×1,25×20'))
        self.assertIn('Размер под ключ', role('check', 'Гайка М8, под ключ 8'))
        self.assertIn('Ø шестерни 44 мм', role('engineer', 'Шестерня 20 зубьев, модуль 2'))
        self.assertIn('Объём конуса 75,398 см³', role('engineer', 'Конус Ø60, высота 80'))
        conflict = role('check','Фланец Ø30, 12 отверстий Ø8 на окружности 24')
        self.assertIn('на край', conflict)
        self.assertIn('пересекаются', conflict)

    def test_dimension_consistency(self):
        case = 'Корпус 12 см × 80 мм × 3 см, стенка 2 мм'
        self.assertIn('116 × 76 × 28 мм', role('engineer', case))
        self.assertIn('Зубьев · 30', role('design','Шестерня 30×0,2×0,6 см'))
        self.assertIn('Наружный Ø шестерни 64 мм',role('engineer','Шестерня 30×0,2×0,6 см'))
        self.assertIn('Ø · 40',role('design','Cylinder 40, height 80'))
        self.assertIn('Высота · 8',role('design','Гайка М12×1,75×8'))
        self.assertIn('Длина · 30',role('design','Болт М6×3см'))
        self.assertIn('Обод 30 мм',role('engineer','Фланец Ø90, под 4 болта Ø6, центр Ø30 на окружности 66'))
        self.assertIn('Окружность · 66',role('design','Фланец Ø90, под 4 болта Ø6, центр Ø30 на окружности 66'))
        self.assertIn('Обод 30 мм',role('engineer','Кольцо Ø80 мм, внутри Ø20 мм, толщина 4'))
        self.assertIn('Отверстий · 0',role('design','Пластина 8 см на 5 см на 2 мм без отверстий'))
        self.assertNotIn('не найдено',role('check','Дом с балконом 120×50×20'))
        self.assertNotIn('не найдено',role('check','Куб 5 дюймов'))
        self.assertIn('ориентацию',role('check','Конус Ø40, верхний Ø350, высота 140'))
        self.assertIn('положительными',role('check','Куб -10'))
        self.assertIn('Ø',role('check','Шестерня 12 зубьев, модуль 1, отверстие Ø30'))

    def test_limits_and_private(self):
        self.assertIn('Укажите размеры',role('check','Что-то непонятное'))
        self.assertNotIn('тайна', role('design','Конус Ø60 <private>тайна</private>'))
        with self.assertRaises(ValueError):
            role('check','А'*1001)

    def test_saved_team_and_query_only(self):
        with tempfile.TemporaryDirectory() as root, patch.object(factory37.tasks367,'options',return_value=[]):
            hub = SimpleNamespace(root=Path(root), app=None, add=lambda job,team:(job, team))
            steps = [dict(role=title,skill=key,previous=True) for key,title in factory37.SOLID_RULES.items()]
            plan = dict(name='3D', agents=steps)
            saved = factory37.command(hub,dict(op='factorySave', team=plan))
            request = 'Корпус 50×30×10, стенка 1'
            job, team = factory37.command(hub,dict(op='factoryRun',team=saved['teams'][0],query=request))
            self.assertEqual(job['roles'],[-1,-1,-1])
            self.assertEqual(job['body'], request)
            self.assertEqual([step['previous'] for step in team['agents']],[False,True,True])


if __name__ == '__main__':
    unittest.main()
