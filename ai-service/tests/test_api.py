from fastapi.testclient import TestClient
from app.main import app, parse_label

def test_label_validation():
    assert parse_label("fresh_apple") == ("fresh", "apple")
    assert parse_label("normal_apple") is None
    assert parse_label("fresh_mango") is None

def test_missing_model_fails_closed():
    with TestClient(app) as client:
        assert client.get("/health").status_code == 200
        assert client.get("/ready").status_code == 503
        assert client.get("/model/info").json()["available"] is False
        assert client.post("/predict/segment").status_code == 503
        assert client.post("/predict/image", files={"file": ("x.jpg", b"invalid", "image/jpeg")}).status_code == 422

def test_mocked_detection_marks_low_confidence_uncertain(monkeypatch):
    import io
    from PIL import Image
    import app.main as main
    class Box:
        def __init__(self, confidence, coords):
            self.conf = [confidence]
            self.cls = [0]
            self.xyxy = [coords]
    class MockModel:
        names = {0: 'fresh_apple'}
        def predict(self, image, **kwargs):
            return [type('Result', (), {'boxes': [Box(.9, [10, 5, 90, 45]), Box(.3, [0, 0, 50, 25])]})()]
    monkeypatch.setattr(main, 'model', MockModel())
    monkeypatch.setattr(main, 'QUALITY_MODEL_VALIDATED', True)
    MockModel.names[1] = 'damaged_apple'
    image = Image.new('RGB', (100, 50))
    result = main.run_detection(image, .5)
    assert result['summary'] == {'fresh': 1, 'damaged': 0, 'rotten': 0, 'uncertain': 1}
    assert result['detections'][0]['boundingBox'] == [.1, .1, .9, .9]
    assert result['totalFruits'] == 2


def test_default_threshold_marks_54_percent_uncertain(monkeypatch):
    from PIL import Image
    import app.main as main
    class Box:
        conf = [0.54]
        cls = [0]
        xyxy = [[10, 5, 90, 45]]
    class MockModel:
        names = {0: "fresh_apple"}
        def predict(self, image, **kwargs):
            assert kwargs["imgsz"] == 416
            assert kwargs["iou"] == 0.7
            return [type("Result", (), {"boxes": [Box()]})()]
    monkeypatch.setattr(main, "model", MockModel())
    assert main.DEFAULT_QUALITY_THRESHOLD == 0.8
    result = main.run_detection(Image.new("RGB", (100, 50)), main.DEFAULT_QUALITY_THRESHOLD)
    assert result["detections"][0]["quality"] == "uncertain"
    assert result["detections"][0]["confidence"] == 0.54
    assert result["summary"]["fresh"] == 0
    assert result["summary"]["uncertain"] == 1

def test_image_and_frame_default_threshold_and_normalized_boxes(monkeypatch):
    import io
    from PIL import Image
    import app.main as main
    class Box:
        conf = [0.54]
        cls = [0]
        xyxy = [[10, 5, 90, 45]]
    class MockModel:
        names = {0: 'fresh_apple'}
        def predict(self, image, **kwargs):
            return [type('Result', (), {'boxes': [Box()]})()]
    buffer = io.BytesIO()
    Image.new('RGB', (100, 50)).save(buffer, format='JPEG')
    monkeypatch.setattr(main, 'model', MockModel())
    with TestClient(app) as client:
        for endpoint in ('/predict/image', '/predict/frame'):
            response = client.post(endpoint, files={'file': ('fruit.jpg', buffer.getvalue(), 'image/jpeg')})
            assert response.status_code == 200
            item = response.json()['detections'][0]
            assert item['quality'] == 'uncertain'
            assert item['confidence'] == .54
            assert item['boundingBox'] == [.1, .1, .9, .9]


def test_unvalidated_model_never_returns_definitive_fresh(monkeypatch):
    from PIL import Image
    import app.main as main
    class Box:
        conf = [0.99]
        cls = [0]
        xyxy = [[0, 0, 100, 50]]
    class MockModel:
        names = {0: "fresh_apple"}
        def predict(self, image, **kwargs):
            return [type("Result", (), {"boxes": [Box()]})()]
    monkeypatch.setattr(main, 'model', MockModel())
    monkeypatch.setattr(main, 'QUALITY_MODEL_VALIDATED', False)
    result = main.run_detection(Image.new('RGB', (100, 50)), .8)
    assert result['detections'][0]['quality'] == 'uncertain'
    assert result['detections'][0]['rawQuality'] == 'fresh'
    assert result['detections'][0]['uncertaintyReason'] == 'model_not_independently_validated'

def test_fresh_cannot_be_accepted_without_a_damage_class(monkeypatch):
    from PIL import Image
    import app.main as main
    class Box:
        conf = [0.99]
        cls = [0]
        xyxy = [[0, 0, 100, 50]]
    class MockModel:
        names = {0: 'fresh_apple', 1: 'rotten_apple'}
        def predict(self, image, **kwargs):
            return [type('Result', (), {'boxes': [Box()]})()]
    monkeypatch.setattr(main, 'model', MockModel())
    monkeypatch.setattr(main, 'QUALITY_MODEL_VALIDATED', True)
    result = main.run_detection(Image.new('RGB', (100, 50)), .8)
    assert result['detections'][0]['quality'] == 'uncertain'
    assert result['detections'][0]['uncertaintyReason'] == 'damage_class_not_supported'

def test_webp_and_annotated_image(monkeypatch):
    import io, base64
    from PIL import Image
    import app.main as main
    class MockModel:
        names = {0: 'fresh_apple'}
        def predict(self, image, **kwargs):
            box = type('Box', (), {'conf': [.54], 'cls': [0], 'xyxy': [[1, 2, 8, 9]]})()
            return [type('Result', (), {'boxes': [box]})()]
    monkeypatch.setattr(main, 'model', MockModel())
    image = io.BytesIO()
    Image.new('RGB', (10, 10)).save(image, format='WEBP')
    with TestClient(app) as client:
        response = client.post('/predict/image?annotated=true', files={'file': ('x.webp', image.getvalue(), 'image/webp')})
        assert response.status_code == 200
        assert response.json()['detections'][0]['quality'] == 'uncertain'
        with Image.open(io.BytesIO(base64.b64decode(response.json()['annotatedImageBase64']))) as annotated:
            assert annotated.format == 'JPEG' and annotated.size == (10, 10)
        assert client.post('/predict/image', files={'file': ('x.jpg', image.getvalue(), 'image/jpeg')}).status_code == 422
