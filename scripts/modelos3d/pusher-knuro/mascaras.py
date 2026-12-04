"""Máscaras por pieza de la lámina raster (KF 3.01 pág. 123) por color + región. → lam/masks.npz, lam/etiquetas.png"""
import numpy as np, pathlib
from PIL import Image
from scipy import ndimage as nd
H = pathlib.Path(__file__).parent
a = np.asarray(Image.open(H/'lam/p123.png').convert('RGB')).astype(int); R,G,B = a[...,0],a[...,1],a[...,2]
mx, mn = a.max(-1), a.min(-1); sat = mx-mn
fondo = (mn > 245)
yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]
def lleno(m, s=3):
    m = nd.binary_closing(m, iterations=s); return nd.binary_fill_holes(m)
def mayor(m, n=1):
    l, k = nd.label(m); 
    if k == 0: return m
    s = nd.sum(m, l, range(1, k+1)); idx = np.argsort(s)[::-1][:n]+1
    return np.isin(l, idx)
rojo = (R > 120) & (R-G > 60) & (R-B > 50) & ~((R>200)&(G>100)&(B<60))
naranja = (R > 200) & (G > 90) & (G < 180) & (B < 60)
amar = (R > 120) & (G > 120) & (B < 80) & (abs(R-G) < 60)
azul = (B > 120) & (B-R > 50) & (B-G > 40)
oscuro_o_gris = ~fondo
M = {}
M['f1045'] = mayor(lleno(rojo), 1)
M['g1016'] = mayor(lleno(amar | (oscuro_o_gris & nd.binary_dilation(amar, iterations=6) & (sat<60))), 1)
M['v1017'] = mayor(lleno(azul | (oscuro_o_gris & nd.binary_dilation(azul, iterations=8) & (sat<60) & (xx>2000) & (xx<2620))), 2)
M['p9002_n'] = mayor(lleno(naranja), 1)
resto = oscuro_o_gris & ~nd.binary_dilation(M['f1045']|M['g1016']|M['v1017']|M['p9002_n'], iterations=2)
M['k0566'] = mayor(lleno(resto & (xx < 1460) & (yy < 560)), 1)
M['c1018'] = mayor(lleno(resto & (xx > 1820) & (xx < 2040) & (yy > 380) & (yy < 1050), 2), 2)
pl = mayor(lleno(resto & (xx > 2600)), 1)
M['p9002'] = mayor(lleno(pl | M['p9002_n'], 2), 1)
del M['p9002_n']
np.savez_compressed(H/'lam/masks.npz', **M)
col = {'k0566':(150,150,150),'f1045':(230,60,60),'g1016':(210,200,0),'c1018':(40,40,40),'v1017':(60,60,230),'p9002':(240,140,0)}
img = np.full(a.shape, 255, np.uint8)
for k,m in M.items(): img[m] = col[k]; print(k, int(m.sum()), 'bbox x', xx[m].min(), xx[m].max(), 'y', yy[m].min(), yy[m].max())
Image.fromarray(img).resize((712, 344)).save(H/'lam/etiquetas.png')
