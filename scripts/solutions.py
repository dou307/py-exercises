"""Reviewed additions. Keys are zero-based source and question positions in the pinned export."""
FIX = {'0.40':['***** hello *****'],'2.5':'TRUE','5.16':['2'],'7.17':['B','F','G'],
       '11.2':'FALSE','11.15':'A', **{f'15.{i}':v for i,v in enumerate('BDCBACCB')},'15.8':['A','B','E']}
SOLUTIONS = {
'8.2': '''from decimal import Decimal
balance, rate, amount = map(Decimal, input().split())
rate /= 100
if balance * rate >= amount:
    print('Lifelong!')
else:
    years = 0
    while balance > 0:
        balance = balance * (1 + rate) - amount
        years += 1
    print(years)''',
'9.37': '''from ast import literal_eval
numbers = literal_eval(input())
print(*dict.fromkeys(numbers))''',
'9.38': '''from ast import literal_eval
print(sum(literal_eval(input())))''',
'3.0': '''from decimal import Decimal
price = Decimal(input())
n = int(input())
print(f"您本次购买{n}支铅笔，消费总金额为：{int(price*n)} 元")''',
'3.2': '''text, word = input(), input()
i = text.lower().index(word.lower())
print(text[:i] + '*' * len(word) + text[i + len(word):])''',
'12.0': '''counts = {}
for ch in input().lower():
    if 'a' <= ch <= 'z':
        counts[ch] = counts.get(ch, 0) + 1
for ch, n in counts.items():
    print(f'{ch}:{n}')''',
'15.9': '''import re, sys
from collections import Counter
text = sys.stdin.read().split('#', 1)[0].lower()
freq = Counter(w[:15] for w in re.findall(r'[a-z0-9_]+', text))
print(len(freq))
for w in sorted(freq, key=lambda w: (-freq[w], w))[:len(freq)//10]:
    print(f'{freq[w]}:{w}')''',
'15.10': '''import operator
ops = {'+': operator.add, '-': operator.sub, '*': operator.mul, '/': operator.truediv}
a, op, b = float(input()), input().strip(), float(input())
if op == '/' and b == 0:
    print('divided by zero')
else:
    print(f'{ops[op](a,b):.2f}')''',
'16.0': 'def fn(a, n):\n    return sum(int(str(a)*i) for i in range(1,n+1))',
'16.1': '''def prime(p):
    return p >= 2 and all(p % i for i in range(2, int(p**0.5)+1))

def PrimeSum(m, n):
    return sum(i for i in range(m, n+1) if prime(i))''',
'16.2': 'def CountDigit(number, digit):\n    return str(number).count(str(digit))',
'16.5': "def acronym(phrase):\n    return ''.join(w[0].upper() for w in phrase.split())",
'16.6': 'print(int(input()) + int(input()))',
'16.7': 'from ast import literal_eval\na,b,c = map(literal_eval,input().split())\nprint(b*b-4*a*c)',
'16.8': "print('人生苦短，我学Python')",
'16.9': "m = int(input())\nprint('sum =', sum(range(11, m+1)))",
'16.12': "a,n = input().split()\nprint('s =', sum(int(a*i) for i in range(1,int(n)+1)))",
'16.13': "s = sum(1/(2*i+1) for i in range(int(input())))\nprint(f'sum = {s:.6f}')",
'16.14': "s = sum((-1)**i*(i+1)/(2*i+1) for i in range(int(input())))\nprint(f'{s:.3f}')",
'16.16': "x,b = input().split(',')\nprint(int(x,int(b)))",
'16.17': "print(*sorted(map(int,input().split())),sep='->')",
'16.19': "m,n = map(int,input().split())\ns = sum(i*i+1/i for i in range(m,n+1))\nprint(f'sum = {s:.6f}')",
'16.28': 'from collections import Counter\nn,*a = map(int,input().split())\nprint(*Counter(a).most_common(1)[0])',
'16.29': 'n = int(input())\na = list(map(int,input().split()))\nprint(max(a),a.index(max(a)))',
'16.30': 'print(input()[::-1])',
'16.37': 'print(len(input().split()))',
'16.38': "print(''.join(sorted(set(input()))))",
'16.42': 'print(int(input()[::-1]))',
'16.43': "s = input()\nprint(s)\nprint('Yes' if s == s[::-1] else 'No')",
'16.46': '''m,n = map(int,input().split())
a = [x for x in range(max(m,2),n+1) if all(x%i for i in range(2,int(x**0.5)+1))]
print(len(a),sum(a))''',
'16.54': 'import math\na,b = map(int,input().split())\nprint(math.gcd(a,b),math.lcm(a,b))',
'16.64': 'm,n = map(int,input().split())\nfor _ in range(m):\n    print(sum(map(int,input().split())))',
'16.70': '''n = int(input())
s = 0
for i in range(1, n+1, 2):
    f = 1
    for j in range(2, i+1):
        f *= j
    s += f
print(f'n={n},s={s}')''',
'16.76': '''from ast import literal_eval
n = int(input())
edges = total = 0
for _ in range(n):
    for adj in literal_eval(input()).values():
        edges += len(adj)
        total += sum(adj.values())
print(n,edges,total)''',
'16.80': '''from collections import Counter
import sys
n, *years = map(int,sys.stdin.read().split())
for year,count in sorted(Counter(years).items()):
    print(f'{year}:{count}')''',
'16.84': '''a = list(map(int,input().split(',')))
target = int(input())
seen = {}
for j,x in enumerate(a):
    if target-x in seen:
        print(seen[target-x],j)
        break
    seen[x] = j
else:
    print('no answer')''',
'16.85': '''from ast import literal_eval
from json import dumps
a,b = literal_eval(input()),literal_eval(input())
for k,v in b.items():
    a[k] = a.get(k,0)+v
keys = sorted(a,key=lambda k: ord(k) if isinstance(k,str) else k)
print('{' + ','.join(f'{dumps(k)}:{a[k]}' for k in keys) + '}')''',
'16.92': '''students = []
for _ in range(int(input())):
    sid,name,*scores = input().split()
    students.append((name,sid,sum(map(int,scores))))
print(*max(students,key=lambda s:s[2]))''',
}
# Inputs and expectations are written independently of the submitted implementations.
EXTRA = {
'0.47':('', '=======\nPYTHON\n======='),'0.48':('', '2868'),'0.49':('0\n0','0'),'0.50':('', 'Welcome!'),
'1.21':('100 100 100','1.000吨'),'1.22':('1\n1','1'),'1.23':('010','零一零'),'1.24':('aAzZ!','zZaA!'),
'3.0':('1.0\n1','您本次购买1支铅笔，消费总金额为：1 元'),'3.2':('a AbC!\nabc','a ***!'),
'5.17':('1900 2','28'),'5.18':('1\n-2\n1','1.00 1.00'),'5.19':('9,1','9'),'5.20':('12345678901','123****8901'),
'6.18':('3\n1\n2\n49','No\nYes\nNo'),'6.19':('1','2'),'6.20':('1','2.449490'),'6.21':('4','1634\n8208\n9474'),'6.22':('1','     *     '),
'8.0':('50','应付的行李费是：10.00'),'8.2':('100 10 100','2'),
'9.33':('100 100',''),'9.34':('1000000000','10 1'),'9.35':('ab\naB','no'),'9.36':('A-b!a','yes'),'9.37':('[3,3,3]','3'),'9.38':('[]','0'),
'10.20':('7','Sun'),'10.21':('6,7,8,9,10',''),'10.22':('ABC\na','0'),'10.24':('104 105','1'),
'12.0':('Zz! a1A中','z:2\na:2'),'13.0':('2\n2 50 50 50\n1 50 50 50','1 150 50 50 50\n2 150 50 50 50'),
'14.21':('0.001 0','cos(0.0) = 1.0000'),'14.22':('[[-1,1]]','0.0 '),'14.23':('[3,2,1]\n0','3.0'),'14.24':('2 3 0','fib(0) = 1\n2'),
'15.9':('B a c d e f g h i j #ignored','10\n1:a'),'15.10':('3\n-\n3','0.00'),
'16.0':('9 1','9'),'16.1':('1 2','2'),'16.2':('-1 2','Number of digit 2 in -1: 0'),'16.5':('  a  B c  ','ABC'),
'16.6':('-1\n1','0'),'16.7':('1 2 1','0'),'16.8':('', '人生苦短，我学Python'),'16.9':('20','sum = 155'),
'16.12':('3 1','s = 3'),'16.13':('1','sum = 1.000000'),'16.14':('1','1.000'),'16.16':('ff,16','255'),
'16.17':('1 -1 1','-1->1->1'),'16.19':('1 1','sum = 2.000000'),'16.28':('1 -9','-9 1'),'16.29':('2\n-1 -1','-1 0'),
'16.30':('a b','b a'),'16.37':('    ','0'),'16.38':('aaa','a'),'16.42':('700','7'),'16.43':('Aa','Aa\nNo'),
'16.46':('1 1','0 0'),'16.54':('1 1','1 1'),'16.64':('1 1\n-5','-5'),'16.70':('1','n=1,s=1'),
'16.76':("1\n{'a':{}}",'1 0 0'),'16.80':('2\n50 0','0:1\n50:1'),'16.84':('3,3\n6','0 1'),
'16.85':('{1:0}\n{1:1}','{1:1}'),'16.92':('1\n00001 Li 0 0 0','Li 00001 0')}
