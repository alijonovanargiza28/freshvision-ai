"""ImageFolder baseline. Input must already be split by capture group."""
import argparse
from pathlib import Path
import torch
from torch import nn
from torch.utils.data import DataLoader
from torchvision import datasets, models, transforms

p = argparse.ArgumentParser()
p.add_argument('--data', required=True, type=Path, help='Directory containing train and val ImageFolder directories')
p.add_argument('--epochs', type=int, default=30)
p.add_argument('--batch', type=int, default=16)
p.add_argument('--lr', type=float, default=0.0001)
p.add_argument('--seed', type=int, default=42)
p.add_argument('--output', default='ml/experiments/classifier-best.pth')
a = p.parse_args()
torch.manual_seed(a.seed)
device = 'cuda' if torch.cuda.is_available() else 'cpu'
train = datasets.ImageFolder(a.data/'train', transforms.Compose([transforms.Resize((224,224)), transforms.RandomHorizontalFlip(), transforms.RandomRotation(10), transforms.ColorJitter(brightness=.1,contrast=.1), transforms.ToTensor(), transforms.Normalize([.485,.456,.406],[.229,.224,.225])]))
val = datasets.ImageFolder(a.data/'val', transforms.Compose([transforms.Resize((224,224)), transforms.ToTensor(), transforms.Normalize([.485,.456,.406],[.229,.224,.225])]))
if train.class_to_idx != val.class_to_idx: raise ValueError('Train and validation class mappings differ')
model = models.resnet18(weights=models.ResNet18_Weights.DEFAULT)
model.fc = nn.Linear(model.fc.in_features, len(train.classes)); model.to(device)
optimizer = torch.optim.AdamW(model.parameters(), lr=a.lr)
criterion = nn.CrossEntropyLoss(); best = float('inf'); stale = 0
for epoch in range(a.epochs):
    for phase, dataset in [('train',train),('val',val)]:
        model.train(phase == 'train'); total = 0.0
        for x,y in DataLoader(dataset,batch_size=a.batch,shuffle=(phase=='train')):
            x,y=x.to(device),y.to(device); optimizer.zero_grad()
            with torch.set_grad_enabled(phase=='train'):
                loss=criterion(model(x),y)
                if phase=='train': loss.backward(); optimizer.step()
            total += loss.item()*len(y)
        loss=total/len(dataset); print(f'{epoch+1} {phase} loss={loss:.4f}')
        if phase=='val':
            if loss<best:
                best=loss; stale=0; Path(a.output).parent.mkdir(parents=True,exist_ok=True)
                torch.save({'state_dict':model.state_dict(),'classes':train.classes,'epoch':epoch+1,'val_loss':best},a.output)
            else: stale+=1
    if stale>=10: break
